import os
import re
import time
import threading
import json
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
from serpapi import GoogleSearch
from dotenv import load_dotenv
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

load_dotenv()
API_KEY = os.getenv("SERPAPI_KEY")

# ─── Your Mama's Cost Prices ───────────────────────────────────────
COST_PRICES_PER_KG = {
    "Cashew":          920,
    "Almond":          870,
    "Raisins":         460,
    "Pistachio":      1080,
    "Anjeer":          930,
    "Walnuts":        1420,
    "Dried Dates":     220,
    "Dried Apricots":  400,
    "Makhana":         1100,
}

# ─── OFFICIAL AMAZON INDIA FEES (Dried Fruits) ────────────────────
GST_ON_FEES_PCT = 0.18

def get_referral_rate(price):
    if price <= 300: return 0.00
    if price <= 500: return 0.06
    if price <= 1000: return 0.08
    return 0.09

def get_closing_fee(price):
    if price <= 500: return 13
    if price <= 1000: return 26
    return 71

def get_easy_ship_fee(weight_g):
    if weight_g <= 500: return 65
    if weight_g <= 1000: return 85
    if weight_g <= 2000: return 122
    return 122 + (34 * ((weight_g - 2000 + 999) // 1000))

# ─── SKU Configuration ────────────────────────────────────────────
SKUS = {
    "Cashew":          ["cashew nuts 100g", "cashew nuts 200g", "cashew nuts 250g", "cashew nuts 500g", "cashew nuts 1kg"],
    "Almond":          ["almonds 100g", "almonds 200g", "almonds 250g", "almonds 500g", "almonds 1kg"],
    "Raisins":         ["raisins 100g", "raisins 200g", "raisins 250g", "raisins 500g", "raisins 1kg"],
    "Pistachio":       ["pistachios 100g", "pistachios 200g", "pistachios 250g", "pistachios 500g", "pistachios 1kg"],
    "Anjeer":          ["anjeer dry figs 100g", "anjeer dry figs 200g", "anjeer dry figs 250g", "anjeer dry figs 500g", "anjeer dry figs 1kg"],
    "Walnuts":         ["walnuts 100g", "walnuts 200g", "walnuts 250g", "walnuts 500g", "walnuts 1kg"],
    "Dried Dates":     ["chhuara dried dates 100g", "chhuara dried dates 200g", "chhuara dried dates 250g", "chhuara dried dates 500g", "chhuara dried dates 1kg"],
    "Dried Apricots":  ["dried apricots 100g", "dried apricots 200g", "dried apricots 250g", "dried apricots 500g", "dried apricots 1kg"],
    "Makhana":         ["makhana 100g", "makhana 200g", "makhana 250g", "makhana 500g", "makhana 1kg"],
}

PRODUCT_KEYWORDS = {
    "Cashew":         ["cashew", "kaju"],
    "Almond":         ["almond", "badam"],
    "Raisins":        ["raisin", "kishmish", "kismis"],
    "Pistachio":      ["pistachio", "pista"],
    "Anjeer":         ["anjeer", "fig"],
    "Walnuts":        ["walnut", "akhrot"],
    "Dried Dates":    ["chhuara", "dried date", "dry date"],
    "Dried Apricots": ["apricot", "jardalu", "khubani"],
    "Makhana":        ["makhana", "fox nut", "foxnut", "lotus seed"],
}

MAX_WORKERS = 4
MAX_RETRIES = 3
RETRY_DELAY = 2

# Style constants
HEADER_BG = "2E4057"
HEADER_FG = "FFFFFF"
GREEN = "1A7A4A"
ORANGE = "D4730A"
RED = "C0392B"
LIGHT_GREEN = "E9F7EF"
LIGHT_YELLOW = "FFF9E6"
LIGHT_RED = "FDEDEC"

print_lock = threading.Lock()
def safe_print(msg):
    with print_lock:
        print(msg)

# ─── Weight Functions ─────────────────────────────────────────────
def extract_weight_g(text):
    if not text: return None
    text = str(text).lower()
    
    kg_match = re.search(r'(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilogram)', text)
    if kg_match:
        return int(float(kg_match.group(1)) * 1000)
    
    g_match = re.search(r'(\d+)\s*(?:g|gm|gms|gram)', text)
    if g_match:
        return int(g_match.group(1))
    
    g_nospace = re.search(r'(\d+)(?:g|gm)\b', text)
    if g_nospace:
        return int(g_nospace.group(1))
    
    return None

def is_weight_relevant(listing_weight, target_weight):
    """
    STRICT weight matching - ensures correct pack size comparison
    """
    if not listing_weight or not target_weight:
        return False
    
    # Calculate percentage difference
    diff_percent = abs(listing_weight - target_weight) / target_weight * 100
    
    # STRICT tolerance: only 15% variation allowed
    # This ensures 100g doesn't match with 250g
    if diff_percent <= 15:
        return True
    
    return False

def clean_price(value):
    if not value: return None
    cleaned = re.sub(r"[^\d.]", "", str(value))
    try:
        return float(cleaned) if cleaned else None
    except ValueError:
        return None

# ─── Profit Calculator ────────────────────────────────────────────
def get_cost_for_weight(sku_name, weight_g):
    cost_per_kg = COST_PRICES_PER_KG.get(sku_name)
    if not cost_per_kg or not weight_g:
        return None
    return round(cost_per_kg * (weight_g / 1000), 2)

def calculate_profit(selling_price, cost, weight_g):
    if not selling_price or not cost:
        return None
    
    referral_fee = round(selling_price * get_referral_rate(selling_price), 2)
    closing_fee = get_closing_fee(selling_price)
    shipping_fee = get_easy_ship_fee(weight_g)
    
    fees_before_gst = referral_fee + closing_fee + shipping_fee
    gst = round(fees_before_gst * GST_ON_FEES_PCT, 2)
    total_fees = fees_before_gst + gst
    
    profit = round(selling_price - cost - total_fees, 2)
    margin = round((profit / selling_price) * 100, 1) if selling_price else 0
    
    # Decision maker
    if profit >= 30:
        decision = "🔥 MUST LIST"
        decision_color = "🟢"
    elif profit >= 15:
        decision = "✅ GOOD"
        decision_color = "🟢"
    elif profit >= 5:
        decision = "⚠️ MAYBE"
        decision_color = "🟡"
    elif profit >= 0:
        decision = "⚪ BREAK EVEN"
        decision_color = "⚪"
    else:
        decision = "❌ DON'T LIST"
        decision_color = "🔴"
    
    return {
        "profit": profit,
        "margin": margin,
        "decision": decision,
        "decision_color": decision_color,
        "referral_fee": referral_fee,
        "closing_fee": closing_fee,
        "shipping_fee": shipping_fee,
        "gst": gst,
        "total_fees": total_fees
    }

def opportunity_score(rating, reviews, price, avg_price):
    score = 0
    if rating and rating < 4.0: score += 2
    if reviews and reviews < 500: score += 2
    if price and avg_price and price > avg_price * 1.05: score += 2
    
    if score >= 4: return "🔥 HIGH"
    if score >= 2: return "⚡ MEDIUM"
    return "LOW"

# ─── Fetch Listings ───────────────────────────────────────────────
def fetch_listings(sku_name, query):
    params = {
        "engine": "amazon",
        "amazon_domain": "amazon.in",
        "k": query,
        "api_key": API_KEY,
        "num": 20,
    }
    
    target_weight = extract_weight_g(query)
    
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            if attempt > 1:
                time.sleep(RETRY_DELAY * attempt)
            
            results = GoogleSearch(params).get_dict()
            if "error" in results:
                return []
            
            items = results.get("organic_results", [])
            prices = [clean_price(i.get("price")) for i in items if clean_price(i.get("price"))]
            avg_price = sum(prices) / len(prices) if prices else None
            
            listings = []
            for item in items:
                if item.get("is_sponsored"):
                    continue
                
                title = item.get("title", "")
                price = clean_price(item.get("price"))
                weight = extract_weight_g(title)
                
                if not is_weight_relevant(weight, target_weight):
                    continue
                
                title_lower = title.lower()
                keywords = PRODUCT_KEYWORDS.get(sku_name, [])
                if keywords and not any(kw in title_lower for kw in keywords):
                    continue
                
                cost = get_cost_for_weight(sku_name, weight or target_weight)
                profit_data = calculate_profit(price, cost, weight) if price and cost else None
                price_per_100g = round((price / weight) * 100, 2) if price and weight else None
                
                listings.append({
                    "Brand": (item.get("brand") or title.split()[0])[:30],
                    "Title": title[:70],
                    "Weight": f"{weight}g" if weight else "—",
                    "Price": f"₹{price}" if price else "—",
                    "₹/100g": f"₹{price_per_100g}" if price_per_100g else "—",
                    "Our Cost": f"₹{cost}" if cost else "—",
                    "Profit": f"₹{profit_data['profit']}" if profit_data else "—",
                    "Margin": f"{profit_data['margin']}%" if profit_data else "—",
                    "Decision": profit_data['decision'] if profit_data else "—",
                    "Rating": f"{item.get('rating', '—')}★" if item.get('rating') else "—",
                    "Reviews": item.get('reviews', '—'),
                    "Opportunity": opportunity_score(item.get('rating'), item.get('reviews'), price, avg_price),
                    "ASIN": item.get('asin', '—'),
                })
            
            return listings
            
        except Exception as e:
            if attempt == MAX_RETRIES:
                return []

# ─── Parallel Fetch ───────────────────────────────────────────────
def fetch_all(tasks):
    all_data = {}
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        future_map = {
            executor.submit(fetch_listings, sku, query): label
            for label, sku, query in tasks
        }
        
        for future in as_completed(future_map):
            label = future_map[future]
            try:
                listings = future.result()
                listings = [l for l in listings if l["Price"] != "—"]
                all_data[label] = listings
                print(f"✅ {label}: {len(listings)} listings")
            except:
                all_data[label] = []
    return all_data

# ─── Write Excel ──────────────────────────────────────────────────
def write_excel(all_data, sheet_order, timestamp):
    wb = Workbook()
    ws = wb.active
    ws.title = "DECISION DASHBOARD"
    
    # Title
    ws.merge_cells("A1:M1")
    title = ws["A1"]
    title.value = f"🚀 DRY FRUIT PROFIT DECISION ENGINE — {timestamp}"
    title.font = Font(name="Arial", bold=True, size=14, color=HEADER_BG)
    title.alignment = Alignment(horizontal="center")
    ws.row_dimensions[1].height = 30
    
    # Headers
    headers = ["PRODUCT", "WEIGHT", "OUR COST", "BEST PRICE", "PROFIT", "MARGIN", "DECISION", "OPPORTUNITY", "TOP BRAND", "RATING", "REVIEWS", "MARKET AVG", "ACTION"]
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=2, column=col, value=header)
        cell.font = Font(name="Arial", bold=True, color="FFFFFF", size=10)
        cell.fill = PatternFill("solid", start_color=HEADER_BG)
        cell.alignment = Alignment(horizontal="center")
        cell.border = Border(left=Side(style="thin"), right=Side(style="thin"), top=Side(style="thin"), bottom=Side(style="thin"))
    
    # Column widths
    widths = [15, 8, 10, 10, 10, 10, 15, 12, 15, 8, 10, 12, 15]
    for col, width in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(col)].width = width
    
    # Data
    row = 3
    for label in sheet_order:
        listings = all_data.get(label, [])
        if not listings:
            continue
        
        product, weight = label.split(" – ")
        
        # Find best profitable listing
        profitable = [l for l in listings if l["Profit"] != "—" and float(l["Profit"].replace("₹", "")) > 0]
        if profitable:
            best = max(profitable, key=lambda x: float(x["Profit"].replace("₹", "")))
            profit_val = float(best["Profit"].replace("₹", ""))
            margin_val = float(best["Margin"].replace("%", ""))
            
            # Determine color
            if profit_val >= 30:
                color = LIGHT_GREEN
                action = "🔥 LIST NOW"
            elif profit_val >= 15:
                color = LIGHT_GREEN
                action = "✅ LIST"
            elif profit_val >= 5:
                color = LIGHT_YELLOW
                action = "⚠️ CONSIDER"
            elif profit_val >= 0:
                color = LIGHT_YELLOW
                action = "⚪ BREAK EVEN"
            else:
                color = LIGHT_RED
                action = "❌ SKIP"
            
            # Write row
            data_row = [
                product,
                weight,
                best["Our Cost"],
                best["Price"],
                best["Profit"],
                best["Margin"],
                best["Decision"],
                best["Opportunity"],
                best["Brand"],
                best["Rating"],
                best["Reviews"],
                "—",  # Market avg placeholder
                action
            ]
            
            for col, value in enumerate(data_row, 1):
                cell = ws.cell(row=row, column=col, value=value)
                cell.fill = PatternFill("solid", start_color=color)
                cell.alignment = Alignment(horizontal="center")
                cell.border = Border(left=Side(style="thin"), right=Side(style="thin"), top=Side(style="thin"), bottom=Side(style="thin"))
                if col == 7:  # Decision column
                    cell.font = Font(bold=True)
            
            row += 1
    
    # Summary
    row += 2
    ws.merge_cells(f"A{row}:M{row}")
    summary = ws[f"A{row}"]
    summary.value = "🎯 PROFIT ZONES: 🟢 ₹30+ (MUST LIST) | 🟢 ₹15-29 (GOOD) | 🟡 ₹5-14 (MAYBE) | 🟡 ₹0-4 (BREAK EVEN) | 🔴 Below 0 (DON'T LIST)"
    summary.font = Font(name="Arial", bold=True, size=11)
    summary.alignment = Alignment(horizontal="center")
    
    return wb

# ─── Main ─────────────────────────────────────────────────────────
if __name__ == "__main__":
    timestamp = datetime.now().strftime("%d %b %Y, %I:%M %p")
    file_stamp = datetime.now().strftime("%Y-%m-%d_%H-%M")
    
    # Create tasks
    tasks = []
    sheet_order = []
    for sku, queries in SKUS.items():
        for query in queries:
            weight = query.split()[-1]
            label = f"{sku} – {weight}"
            tasks.append((label, sku, query))
            sheet_order.append(label)
    
    print("🚀 FETCHING COMPETITOR DATA...")
    print("=" * 60)
    
    all_data = fetch_all(tasks)
    
    print("\n" + "=" * 60)
    print("📊 GENERATING DECISION DASHBOARD...")
    
    # Save JSON for HTML - FIXED WEIGHT CONVERSION HERE
    market_data = {}
    for label in sheet_order:
        listings = all_data.get(label, [])
        if not listings:
            continue
        
        product, weight_str = label.split(" – ")
        
        # FIXED: Convert weight string to grams properly
        if "kg" in weight_str:
            # Handle "1kg", "0.5kg", etc.
            weight_num = float(weight_str.replace("kg", ""))
            weight_g = int(weight_num * 1000)
        else:
            # Handle "100g", "250g", etc.
            weight_g = int(weight_str.replace("g", ""))
        
        prices = []
        sellers = []
        for l in listings[:10]:
            price_str = l["Price"].replace("₹", "")
            if price_str != "—":
                price = float(price_str)
                prices.append(price)
                
                # Extract rating and reviews
                rating = None
                if l["Rating"] != "—":
                    try:
                        rating = float(l["Rating"].replace("★", ""))
                    except:
                        pass
                
                reviews = None
                if l["Reviews"] != "—":
                    try:
                        reviews = int(l["Reviews"])
                    except:
                        pass
                
                sellers.append({
                    "brand": l["Brand"],
                    "title": l["Title"],
                    "price": price,
                    "rating": rating,
                    "reviews": reviews
                })
        
        if prices:
            if product not in market_data:
                market_data[product] = {}
            
            market_data[product][str(weight_g)] = {
                "min": round(min(prices)),
                "avg": round(sum(prices) / len(prices)),
                "max": round(max(prices)),
                "suggested": round((sum(prices) / len(prices)) * 0.95),
                "sellers": sellers[:5],
                "fetched_at": timestamp
            }
    
    # Save market_prices.json
    with open("market_prices.json", "w", encoding="utf-8") as f:
        json.dump(market_data, f, indent=2, ensure_ascii=False)
    
    # Save Excel
    wb = write_excel(all_data, sheet_order, timestamp)
    filename = f"Dry_Fruit_Profit_Decisions_{file_stamp}.xlsx"
    wb.save(filename)
    
    print(f"✅ Excel dashboard saved: {filename}")
    print(f"✅ Market data saved: market_prices.json")
    print("\n" + "=" * 60)
    print("🔥 NEXT STEP: Open index.html to see instant decisions!")
    print("=" * 60)