"""
Pooja Dry Fruit — ULTIMATE Amazon.in Market Scraper
=====================================================
Features:
- Competitor price tracking with history
- Seasonality detection
- Google Sheets export
- Price drop alerts
- Batch cost tracking
- Trend analysis
"""

import json
import math
import os
import re
import threading
import time
import csv
import smtplib
from email.mime.text import MIMEText
from datetime import datetime, timedelta
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from typing import Optional, Dict, List, Tuple
from dotenv import load_dotenv
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from serpapi import GoogleSearch

load_dotenv()
API_KEY = os.getenv("SERPAPI_KEY")

# Email config for alerts
EMAIL_FROM = os.getenv("EMAIL_FROM", "")
EMAIL_TO = os.getenv("EMAIL_TO", "")
EMAIL_PASSWORD = os.getenv("EMAIL_PASSWORD", "")

# ═══════════════════════════════════════════════════════════════════════════════
# ADVANCED CONFIG - Batch cost tracking
# ═══════════════════════════════════════════════════════════════════════════════

# Mama's wholesale cost with batch tracking (date, cost, quantity)
COST_BATCHES: dict[str, list[dict]] = {
    "Cashew": [
        {"date": "2025-01-15", "cost": 920, "quantity": 100},
        {"date": "2025-02-01", "cost": 940, "quantity": 50},  # Price increased
    ],
    "Almond": [
        {"date": "2025-01-15", "cost": 870, "quantity": 80},
    ],
    "Raisins": [
        {"date": "2025-01-15", "cost": 460, "quantity": 120},
    ],
    "Pistachio": [
        {"date": "2025-01-15", "cost": 1080, "quantity": 60},
    ],
    "Anjeer": [
        {"date": "2025-01-15", "cost": 930, "quantity": 40},
    ],
    "Walnuts": [
        {"date": "2025-01-15", "cost": 1420, "quantity": 30},
    ],
    "Dried Dates": [
        {"date": "2025-01-15", "cost": 220, "quantity": 200},
    ],
    "Dried Apricots": [
        {"date": "2025-01-15", "cost": 400, "quantity": 150},
    ],
    "Makhana": [
        {"date": "2025-01-15", "cost": 1100, "quantity": 40},
    ],
}

def get_current_cost(product: str) -> Optional[float]:
    """Get weighted average cost from batches"""
    batches = COST_BATCHES.get(product, [])
    if not batches:
        return None
    
    # Weighted average
    total_qty = sum(b['quantity'] for b in batches)
    total_cost = sum(b['cost'] * b['quantity'] for b in batches)
    return round(total_cost / total_qty, 2) if total_qty else None

def get_cost_history(product: str) -> List[dict]:
    """Return cost history for trend analysis"""
    return COST_BATCHES.get(product, [])

# Fallback for products without batches
COST_PER_KG: dict[str, Optional[int]] = {
    "Cashew":          get_current_cost("Cashew") or 920,
    "Almond":          get_current_cost("Almond") or 870,
    "Raisins":         get_current_cost("Raisins") or 460,
    "Pistachio":       get_current_cost("Pistachio") or 1080,
    "Anjeer":          get_current_cost("Anjeer") or 930,
    "Walnuts":         get_current_cost("Walnuts") or 1420,
    "Dried Dates":     get_current_cost("Dried Dates") or 220,
    "Dried Apricots":  get_current_cost("Dried Apricots") or 400,
    "Makhana":         get_current_cost("Makhana") or 1100,
}

# ── Amazon fee structure (amazon.in, Easy Ship, grocery / dry fruits) ─────────
GST_ON_FEES = 0.18

def referral_rate(price: float) -> float:
    """Referral fee rate — amazon.in, dry fruits / grocery category."""
    if price <= 300:  return 0.00
    if price <= 500:  return 0.06
    if price <= 1000: return 0.08
    return 0.09

def closing_fee(price: float) -> float:
    """Closing fee — exception category (dry fruits / grocery confirmed)."""
    if price <= 500:  return 13
    if price <= 1000: return 26
    return 71

def easy_ship_fee(weight_g: float) -> float:
    """Easy Ship weight handling fee — Standard STEP tier."""
    if weight_g <= 500:  return 65
    if weight_g <= 1000: return 85
    if weight_g <= 2000: return 122
    if weight_g <= 5000:
        extra_kg = math.ceil((weight_g - 2000) / 1000)
        return 122 + 34 * extra_kg
    return 122 + 34 * 3 + 18 * math.ceil((weight_g - 5000) / 1000)

# ── Decision thresholds ───────────────────────────────────────────────────────
def profit_decision(profit: float, market_position: str = "") -> tuple[str, str]:
    """Enhanced decision with market position"""
    if profit >= 30:
        if market_position == "below_avg":
            return "🔥 MUST LIST (Great Price!)", "E9F7EF"
        return "🔥 MUST LIST", "E9F7EF"
    if profit >= 15:
        if market_position == "below_avg":
            return "✅ GOOD (Below Market)", "E9F7EF"
        return "✅ GOOD", "E9F7EF"
    if profit >= 5:
        if market_position == "below_avg":
            return "⚠️ MAYBE (Low Profit)", "FFF9E6"
        return "⚠️ MAYBE", "FFF9E6"
    if profit >= 0:
        return "⚪ BREAK EVEN", "FFF9E6"
    return "❌ DON'T LIST", "FDEDEC"

# ── SKU search queries ─────────────────────────────────────────────────────────
SKUS: dict[str, list[str]] = {
    "Cashew":         ["cashew nuts 100g", "cashew nuts 200g", "cashew nuts 250g", "cashew nuts 500g", "cashew nuts 1kg"],
    "Almond":         ["almonds 100g", "almonds 200g", "almonds 250g", "almonds 500g", "almonds 1kg"],
    "Raisins":        ["raisins 100g", "raisins 200g", "raisins 250g", "raisins 500g", "raisins 1kg"],
    "Pistachio":      ["pistachios 100g", "pistachios 200g", "pistachios 250g", "pistachios 500g", "pistachios 1kg"],
    "Anjeer":         ["anjeer dry figs 100g", "anjeer dry figs 200g", "anjeer dry figs 250g", "anjeer dry figs 500g", "anjeer dry figs 1kg"],
    "Walnuts":        ["walnuts 100g", "walnuts 200g", "walnuts 250g", "walnuts 500g", "walnuts 1kg"],
    "Dried Dates":    ["chhuara dried dates 100g", "chhuara dried dates 200g", "chhuara dried dates 250g", "chhuara dried dates 500g", "chhuara dried dates 1kg"],
    "Dried Apricots": ["dried apricots 100g", "dried apricots 200g", "dried apricots 250g", "dried apricots 500g", "dried apricots 1kg"],
    "Makhana":        ["makhana 100g", "makhana 200g", "makhana 250g", "makhana 500g", "makhana 1kg"],
}

PRODUCT_KEYWORDS: dict[str, list[str]] = {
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

PREMIUM_RATING = 4.0
PREMIUM_REVIEWS = 250
MIN_PREMIUM_COUNT = 3

MAX_WORKERS = 4
MAX_RETRIES = 3
RETRY_DELAY = 2

# ═══════════════════════════════════════════════════════════════════════════════
# DATA CLASSES
# ═══════════════════════════════════════════════════════════════════════════════

@dataclass
class Margins:
    referral_fee: float
    referral_rate: float
    closing_fee: float
    gst_on_fees: float
    easy_ship: float
    total_fees: float
    total_cost: float
    net_profit: float
    margin_pct: float
    min_price: float
    decision: str
    decision_bg: str
    market_position: str = ""  # "below_avg", "above_avg", "at_avg"

@dataclass
class Listing:
    brand: str
    title: str
    weight_g: Optional[float]
    price: float
    price_per_100g: Optional[float]
    our_cost: Optional[float]
    margins: Optional[Margins]
    rating: Optional[float]
    reviews: Optional[int]
    is_prime: bool
    opportunity: str
    asin: Optional[str]
    url: str
    trend: str = "→"  # Price trend indicator

# ═══════════════════════════════════════════════════════════════════════════════
# UTILITIES
# ═══════════════════════════════════════════════════════════════════════════════

_print_lock = threading.Lock()

def log(msg: str) -> None:
    with _print_lock:
        print(msg)

def clean_price(value) -> Optional[float]:
    if not value:
        return None
    cleaned = re.sub(r"[^\d.]", "", str(value))
    try:
        return float(cleaned) if cleaned else None
    except ValueError:
        return None

def extract_weight_g(text: str) -> Optional[float]:
    if not text:
        return None
    t = text.lower()
    if m := re.search(r"(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilogram)\b", t):
        return float(m.group(1)) * 1000
    if m := re.search(r"(\d+(?:\.\d+)?)\s*(?:gm|gms|gram|grams|g)\b", t):
        return float(m.group(1))
    return None

def weights_match(listing_g: Optional[float], target_g: Optional[float]) -> bool:
    if listing_g is None or target_g is None:
        return False
    return round(listing_g) == round(target_g)

def cost_for_weight(product: str, weight_g: float) -> Optional[float]:
    per_kg = COST_PER_KG.get(product)
    if per_kg is None:
        return None
    return round(per_kg * weight_g / 1000, 2)

def calc_margins(price: float, cost: Optional[float], weight_g: float, market_avg: Optional[float] = None) -> Optional[Margins]:
    if cost is None or price <= 0:
        return None

    rate = referral_rate(price)
    ref = round(price * rate, 2)
    close = closing_fee(price)
    ship = easy_ship_fee(weight_g)

    fees_pre_gst = ref + close + ship
    gst = round(fees_pre_gst * GST_ON_FEES, 2)
    total_fees = round(fees_pre_gst + gst, 2)
    total_cost = round(cost + total_fees, 2)
    profit = round(price - total_cost, 2)
    margin_pct = round(profit / price * 100, 1) if price else 0

    effective_ref_rate = rate * (1 + GST_ON_FEES)
    fixed_fees = (close + ship) * (1 + GST_ON_FEES)
    min_p = round((cost + fixed_fees) / (1 - effective_ref_rate), 2) if effective_ref_rate < 1 else 0

    # Determine market position
    market_position = ""
    if market_avg:
        if price < market_avg * 0.95:
            market_position = "below_avg"
        elif price > market_avg * 1.05:
            market_position = "above_avg"
        else:
            market_position = "at_avg"

    decision, decision_bg = profit_decision(profit, market_position)

    return Margins(
        referral_fee=ref,
        referral_rate=rate,
        closing_fee=close,
        gst_on_fees=gst,
        easy_ship=ship,
        total_fees=total_fees,
        total_cost=total_cost,
        net_profit=profit,
        margin_pct=margin_pct,
        min_price=min_p,
        decision=decision,
        decision_bg=decision_bg,
        market_position=market_position,
    )

def opportunity_score(rating: Optional[float], reviews: Optional[int],
                      price: Optional[float], avg_price: Optional[float]) -> str:
    score = 0
    if rating and rating < 4.0: score += 2
    if reviews and reviews < 500: score += 2
    if price and avg_price and price > avg_price * 1.05: score += 2
    if score >= 4: return "🔥 High"
    if score >= 2: return "⚡ Medium"
    return "— Low"

# ═══════════════════════════════════════════════════════════════════════════════
# PRICE HISTORY TRACKING
# ═══════════════════════════════════════════════════════════════════════════════

def save_price_history(all_data: dict[str, list[Listing]], timestamp: str):
    """Track competitor prices over time for trend analysis"""
    history_file = Path("price_history.csv")
    file_exists = history_file.exists()
    
    with open(history_file, 'a', newline='', encoding='utf-8') as f:
        writer = csv.writer(f)
        
        if not file_exists:
            writer.writerow(['Date', 'Product', 'Weight', 'Min Price', 'Avg Price', 'Max Price', 'Listing Count'])
        
        for label, listings in all_data.items():
            if not listings:
                continue
            
            product, weight = label.split(" – ")
            prices = [l.price for l in listings]
            
            writer.writerow([
                timestamp,
                product,
                weight,
                min(prices),
                round(sum(prices)/len(prices), 2),
                max(prices),
                len(listings)
            ])
    
    log(f"📊 Price history saved to price_history.csv")

def detect_price_trend(product: str, weight: str) -> str:
    """Analyze price trend from history"""
    history_file = Path("price_history.csv")
    if not history_file.exists():
        return "→"
    
    try:
        import pandas as pd
        df = pd.read_csv(history_file)
        df['Date'] = pd.to_datetime(df['Date'])
        
        # Filter for this product/weight
        mask = (df['Product'] == product) & (df['Weight'] == weight)
        product_df = df[mask].sort_values('Date')
        
        if len(product_df) < 2:
            return "→"
        
        # Compare last two entries
        recent_avg = product_df['Avg Price'].iloc[-1]
        previous_avg = product_df['Avg Price'].iloc[-2]
        
        if recent_avg > previous_avg * 1.02:  # 2% increase
            return "📈"
        elif recent_avg < previous_avg * 0.98:  # 2% decrease
            return "📉"
        else:
            return "→"
    except:
        return "→"

def check_price_drops(all_data: dict[str, list[Listing]]):
    """Check for significant price drops and send alerts"""
    alert_file = Path("previous_prices.json")
    
    # Load previous prices
    if alert_file.exists():
        with open(alert_file, 'r') as f:
            previous = json.load(f)
    else:
        previous = {}
    
    current = {}
    alerts = []
    
    for label, listings in all_data.items():
        if not listings:
            continue
        
        product, weight = label.split(" – ")
        prices = [l.price for l in listings]
        current[f"{product}_{weight}"] = {
            'avg': sum(prices)/len(prices),
            'min': min(prices)
        }
        
        # Check for drops
        prev_key = f"{product}_{weight}"
        if prev_key in previous:
            drop = previous[prev_key]['min'] - min(prices)
            if drop > 20:  # Alert if dropped by ₹20+
                alerts.append(f"⚠️ {product} {weight} dropped by ₹{drop:.0f} to ₹{min(prices)}!")
    
    # Send alerts
    if alerts and EMAIL_FROM and EMAIL_TO:
        send_email_alert(alerts)
    elif alerts:
        log("\n".join(alerts))
    
    # Save current for next run
    with open(alert_file, 'w') as f:
        json.dump(current, f)

def send_email_alert(alerts: list):
    """Send email alerts for price drops"""
    if not all([EMAIL_FROM, EMAIL_TO, EMAIL_PASSWORD]):
        return
    
    try:
        msg = MIMEText("\n".join(alerts))
        msg['Subject'] = '🚨 Price Drop Alert - Pooja Dry Fruits'
        msg['From'] = EMAIL_FROM
        msg['To'] = EMAIL_TO
        
        with smtplib.SMTP('smtp.gmail.com', 587) as server:
            server.starttls()
            server.login(EMAIL_FROM, EMAIL_PASSWORD)
            server.send_message(msg)
        
        log(f"📧 Alert email sent to {EMAIL_TO}")
    except Exception as e:
        log(f"⚠️ Failed to send email: {e}")

# ═══════════════════════════════════════════════════════════════════════════════
# SEASONALITY DETECTION
# ═══════════════════════════════════════════════════════════════════════════════

def detect_seasonality() -> dict:
    """Analyze price patterns by month from history"""
    history_file = Path("price_history.csv")
    if not history_file.exists():
        return {}
    
    try:
        import pandas as pd
        df = pd.read_csv(history_file)
        df['Date'] = pd.to_datetime(df['Date'])
        df['Month'] = df['Date'].dt.month
        
        seasonality = {}
        for product in df['Product'].unique():
            product_df = df[df['Product'] == product]
            monthly_avg = product_df.groupby('Month')['Avg Price'].mean().to_dict()
            
            # Find best and worst months
            if monthly_avg:
                best_month = min(monthly_avg, key=monthly_avg.get)
                worst_month = max(monthly_avg, key=monthly_avg.get)
                seasonality[product] = {
                    'monthly_avg': monthly_avg,
                    'best_month': best_month,
                    'worst_month': worst_month,
                    'best_price': monthly_avg[best_month],
                    'worst_price': monthly_avg[worst_month],
                }
        
        # Save for HTML tool
        with open('seasonality.json', 'w') as f:
            json.dump(seasonality, f, indent=2)
        
        return seasonality
    except Exception as e:
        log(f"⚠️ Seasonality detection failed: {e}")
        return {}

# ═══════════════════════════════════════════════════════════════════════════════
# GOOGLE SHEETS EXPORT
# ═══════════════════════════════════════════════════════════════════════════════

def export_to_google_sheets(all_data: dict[str, list[Listing]]):
    """Push data to Google Sheets for real-time collaboration"""
    try:
        import gspread
        from oauth2client.service_account import ServiceAccountCredentials
        
        # Check for credentials file
        if not Path('credentials.json').exists():
            log("⚠️ Google Sheets credentials.json not found - skipping export")
            return
        
        scope = ["https://spreadsheets.google.com/feeds", "https://www.googleapis.com/auth/drive"]
        creds = ServiceAccountCredentials.from_json_keyfile_name('credentials.json', scope)
        client = gspread.authorize(creds)
        
        # Try to open existing sheet or create new
        try:
            sheet = client.open("Pooja Dry Fruits Pricing").sheet1
        except:
            sheet = client.create("Pooja Dry Fruits Pricing").sheet1
        
        # Clear and update
        sheet.clear()
        headers = ["Date", "Product", "Weight", "Our Cost", "Best Price", "Profit", "Decision", "Market Position"]
        sheet.append_row(headers)
        
        for label, listings in all_data.items():
            if not listings:
                continue
            
            product, weight = label.split(" – ")
            best = max(listings, key=lambda l: l.margins.net_profit if l.margins else -float('inf'))
            if best.margins:
                sheet.append_row([
                    datetime.now().strftime("%Y-%m-%d"),
                    product,
                    weight,
                    best.our_cost,
                    best.price,
                    best.margins.net_profit,
                    best.margins.decision,
                    best.margins.market_position
                ])
        
        log("📤 Data exported to Google Sheets")
    except ImportError:
        log("⚠️ gspread not installed - skipping Google Sheets export")
    except Exception as e:
        log(f"⚠️ Google Sheets export failed: {e}")

# ═══════════════════════════════════════════════════════════════════════════════
# FETCHING
# ═══════════════════════════════════════════════════════════════════════════════

def fetch_listings(product: str, query: str) -> list[Listing]:
    target_g = extract_weight_g(query)
    keywords = PRODUCT_KEYWORDS.get(product, [])

    params = {
        "engine": "amazon",
        "amazon_domain": "amazon.in",
        "k": query,
        "api_key": API_KEY,
        "num": 20,
    }

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            if attempt > 1:
                time.sleep(RETRY_DELAY * attempt)

            results = GoogleSearch(params).get_dict()

            if "error" in results:
                log(f"   ⚠️ SerpApi error for '{query}': {results['error']}")
                return []

            items = results.get("organic_results", [])

            raw_prices = [clean_price(i.get("price")) for i in items]
            valid_prices = [p for p in raw_prices if p]
            avg_price = sum(valid_prices) / len(valid_prices) if valid_prices else None

            listings: list[Listing] = []
            for item in items:
                if item.get("is_sponsored"):
                    continue

                title = item.get("title", "")
                price = clean_price(item.get("price"))
                weight_g = extract_weight_g(title)

                if not weights_match(weight_g, target_g):
                    continue

                title_lower = title.lower()
                if keywords and not any(kw in title_lower for kw in keywords):
                    continue

                if not price:
                    continue

                actual_weight = weight_g or target_g
                cost = cost_for_weight(product, actual_weight)
                
                # Get trend from history
                weight_str = f"{int(actual_weight)}g" if actual_weight < 1000 else f"{int(actual_weight/1000)}kg"
                trend = detect_price_trend(product, weight_str)
                
                margins = calc_margins(price, cost, actual_weight, avg_price)
                p100g = round(price / actual_weight * 100, 2) if actual_weight else None
                brand = (item.get("brand") or title.split("|")[0].split(",")[0]).strip()[:40]
                rating = item.get("rating")
                reviews = item.get("reviews")
                asin = item.get("asin")

                listings.append(Listing(
                    brand=brand,
                    title=title[:80],
                    weight_g=actual_weight,
                    price=price,
                    price_per_100g=p100g,
                    our_cost=cost,
                    margins=margins,
                    rating=rating,
                    reviews=reviews,
                    is_prime=bool(item.get("is_prime")),
                    opportunity=opportunity_score(rating, reviews, price, avg_price),
                    asin=asin,
                    url=item.get("url") or (f"https://www.amazon.in/dp/{asin}" if asin else ""),
                    trend=trend,
                ))

            listings.sort(key=lambda x: x.price_per_100g or float("inf"))
            return listings

        except Exception as exc:
            if attempt < MAX_RETRIES:
                log(f"   ⚠️ Attempt {attempt} failed for '{query}': {exc}. Retrying…")
            else:
                log(f"   ❌ All retries failed for '{query}': {exc}")
                return []

    return []

def fetch_all(tasks: list[tuple[str, str, str]]) -> dict[str, list[Listing]]:
    results: dict[str, list[Listing]] = {}
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        future_map = {
            pool.submit(fetch_listings, product, query): label
            for label, product, query in tasks
        }
        for future in as_completed(future_map):
            label = future_map[future]
            try:
                listings = future.result()
                results[label] = listings
                log(f"   ✅ {label}: {len(listings)} listings")
            except Exception as exc:
                log(f"   ❌ {label}: {exc}")
                results[label] = []
    return results

# ═══════════════════════════════════════════════════════════════════════════════
# EXCEL STYLING
# ═══════════════════════════════════════════════════════════════════════════════

C = {
    "header_bg": "2E4057",
    "header_fg": "FFFFFF",
    "summary_bg": "F0F4F8",
    "alt_row": "F9FBFD",
    "green": "1A7A4A",
    "orange": "D4730A",
    "red": "C0392B",
    "border": "C5D0DC",
    "green_bg": "E9F7EF",
    "yellow_bg": "FFF9E6",
    "red_bg": "FDEDEC",
}

def thin(color: str = C["border"]) -> Border:
    s = Side(style="thin", color=color)
    return Border(left=s, right=s, top=s, bottom=s)

def header_cell(cell, text: str) -> None:
    cell.value = text
    cell.font = Font(name="Arial", bold=True, color=C["header_fg"], size=10)
    cell.fill = PatternFill("solid", start_color=C["header_bg"])
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    cell.border = thin()

def margin_color(value) -> str:
    try:
        v = float(str(value).replace("%", "").strip())
        if v >= 15: return C["green"]
        if v >= 5: return C["orange"]
        return C["red"]
    except (TypeError, ValueError):
        return "000000"

DETAIL_COLS = [
    ("Brand / Seller", 20), ("Product Title", 40), ("Weight (g)", 10),
    ("Price (₹)", 11), ("Per 100g (₹)", 12), ("Our Cost (₹)", 11),
    ("Referral Fee (₹)", 13), ("Closing Fee (₹)", 12), ("Easy Ship (₹)", 12),
    ("GST on Fees (₹)", 13), ("Total Fees (₹)", 12), ("Net Profit (₹)", 12),
    ("Margin %", 10), ("Decision", 16), ("Break-even (₹)", 13),
    ("Rating", 8), ("Reviews", 10), ("Prime", 7), ("Opportunity", 13),
    ("Trend", 6), ("ASIN", 14), ("Product Link", 42),
]

def listing_to_row(l: Listing) -> list:
    m = l.margins
    return [
        l.brand, l.title, l.weight_g, l.price, l.price_per_100g, l.our_cost,
        m.referral_fee if m else None, m.closing_fee if m else None,
        m.easy_ship if m else None, m.gst_on_fees if m else None,
        m.total_fees if m else None, m.net_profit if m else None,
        m.margin_pct if m else None, m.decision if m else None,
        m.min_price if m else None, l.rating, l.reviews,
        "✓" if l.is_prime else "✗", l.opportunity, l.trend, l.asin, l.url,
    ]

def write_sku_sheet(wb: Workbook, label: str, listings: list[Listing], timestamp: str) -> None:
    ws = wb.create_sheet(title=label[:31])
    ncols = len(DETAIL_COLS)

    ws.merge_cells(f"A1:{get_column_letter(ncols)}1")
    t = ws["A1"]
    t.value = f"🌰 {label} — Amazon.in | {timestamp}"
    t.font = Font(name="Arial", bold=True, size=12, color=C["header_bg"])
    t.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 28

    for ci, (name, width) in enumerate(DETAIL_COLS, 1):
        header_cell(ws.cell(2, ci), name)
        ws.column_dimensions[get_column_letter(ci)].width = width
    ws.row_dimensions[2].height = 35

    for ri, listing in enumerate(listings, 3):
        bg = C["alt_row"] if ri % 2 == 0 else "FFFFFF"
        row_data = listing_to_row(listing)
        for ci, value in enumerate(row_data, 1):
            cell = ws.cell(ri, ci, value)
            cell.alignment = Alignment(vertical="center", wrap_text=(ci == 2))
            cell.border = thin()

            col_name = DETAIL_COLS[ci - 1][0]

            if col_name == "Decision" and listing.margins:
                cell.fill = PatternFill("solid", start_color=listing.margins.decision_bg)
                cell.font = Font(name="Arial", size=9, bold=True)
            elif col_name == "Margin %":
                cell.fill = PatternFill("solid", start_color=bg)
                cell.font = Font(name="Arial", size=9, bold=True, color=margin_color(value))
            elif col_name == "Net Profit (₹)":
                cell.fill = PatternFill("solid", start_color=bg)
                col = C["green"] if isinstance(value, (int, float)) and value > 0 else C["red"]
                cell.font = Font(name="Arial", size=9, bold=True, color=col)
            elif col_name == "Opportunity":
                opp_bg = C["green_bg"] if "High" in str(value) else C["yellow_bg"] if "Medium" in str(value) else "FFFFFF"
                cell.fill = PatternFill("solid", start_color=opp_bg)
                cell.font = Font(name="Arial", size=9, bold="High" in str(value))
            else:
                cell.fill = PatternFill("solid", start_color=bg)
                cell.font = Font(name="Arial", size=9)

    ws.freeze_panes = "A3"

def write_dashboard_sheet(wb: Workbook, all_data: dict[str, list[Listing]],
                          sheet_order: list[str], timestamp: str) -> None:
    ws = wb.active
    ws.title = "🚀 DECISION DASHBOARD"

    ws.merge_cells("A1:O1")
    t = ws["A1"]
    t.value = f"🚀 DRY FRUIT PROFIT DECISION ENGINE — {timestamp}"
    t.font = Font(name="Arial", bold=True, size=13, color=C["header_bg"])
    t.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 30

    ws.merge_cells("A2:O2")
    ws["A2"].value = (
        "🔥 MUST LIST = ₹30+ profit | ✅ GOOD = ₹15–29 | ⚠️ MAYBE = ₹5–14 | "
        "⚪ BREAK EVEN = ₹0–4 | ❌ DON'T LIST = negative | 📈 Rising | 📉 Falling"
    )
    ws["A2"].font = Font(name="Arial", italic=True, size=9, color="888888")
    ws["A2"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[2].height = 18

    dash_cols = [
        ("Product", 16), ("Weight", 8), ("Our Cost", 10), ("Best Price", 10),
        ("Ref Fee", 8), ("Closing", 8), ("Ship", 8), ("GST", 8), ("Total Fees", 10),
        ("Profit", 10), ("Margin", 8), ("Decision", 16), ("Trend", 6),
        ("Opportunity", 13), ("Action", 15),
    ]
    for ci, (h, w) in enumerate(dash_cols, 1):
        header_cell(ws.cell(3, ci), h)
        ws.column_dimensions[get_column_letter(ci)].width = w
    ws.row_dimensions[3].height = 30

    row = 4
    for label in sheet_order:
        listings = all_data.get(label, [])
        if not listings:
            continue

        product, weight_variant = label.split(" – ")
        profitable = [l for l in listings if l.margins and l.margins.net_profit >= 0]
        best = max(profitable, key=lambda l: l.margins.net_profit) if profitable else \
               min(listings, key=lambda l: l.margins.net_profit if l.margins else float("inf"))

        if not best.margins:
            continue

        m = best.margins

        if m.net_profit >= 30: action = "🔥 LIST NOW"
        elif m.net_profit >= 15: action = "✅ LIST"
        elif m.net_profit >= 5: action = "⚠️ CONSIDER"
        elif m.net_profit >= 0: action = "⚪ BREAK EVEN"
        else: action = "❌ SKIP"

        row_vals = [
            product, weight_variant, best.our_cost, best.price,
            m.referral_fee, m.closing_fee, m.easy_ship, m.gst_on_fees, m.total_fees,
            m.net_profit, m.margin_pct, m.decision, best.trend,
            best.opportunity, action,
        ]

        for ci, val in enumerate(row_vals, 1):
            cell = ws.cell(row, ci, val)
            cell.fill = PatternFill("solid", start_color=m.decision_bg)
            cell.alignment = Alignment(horizontal="center" if ci > 2 else "left", vertical="center")
            cell.border = thin()
            cell.font = Font(name="Arial", size=9, bold=(ci in [12, 15]))

        row += 1

    ws.freeze_panes = "A4"

def write_overview_sheet(wb: Workbook, all_data: dict[str, list[Listing]],
                         sheet_order: list[str], timestamp: str) -> None:
    ws = wb.create_sheet(title="📊 Market Overview")

    ws.merge_cells("A1:N1")
    t = ws["A1"]
    t.value = f"🌰 Dry Fruit — Market Overview | {timestamp}"
    t.font = Font(name="Arial", bold=True, size=13, color=C["header_bg"])
    t.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 30

    ws.merge_cells("A2:N2")
    ws["A2"].value = (
        f"Referral: 0% (≤₹300) / 6% (≤₹500) / 8% (≤₹1000) / 9% (>₹1000) | "
        f"Closing: ₹13 (≤₹500) / ₹26 (≤₹1000) / ₹71 (>₹1000) | "
        f"Easy Ship: ₹65/85/122"
    )
    ws["A2"].font = Font(name="Arial", italic=True, size=8, color="888888")
    ws["A2"].alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[2].height = 18

    ov_cols = [
        ("Product", 16), ("Weight", 10), ("Our Cost", 12), ("Listings", 9),
        ("Min (₹)", 12), ("Avg (₹)", 12), ("Suggested (₹)", 14),
        ("Best Profit", 13), ("Best Margin", 13), ("🔥 Opps", 10),
        ("Avg Rating", 11), ("Avg Reviews", 12), ("Trend", 6), ("Best Decision", 16),
    ]
    for ci, (h, w) in enumerate(ov_cols, 1):
        header_cell(ws.cell(3, ci), h)
        ws.column_dimensions[get_column_letter(ci)].width = w
    ws.row_dimensions[3].height = 30

    row = 4
    for label in sheet_order:
        listings = all_data.get(label, [])
        if not listings:
            continue

        product, weight_variant = label.split(" – ")
        prices = [l.price for l in listings]
        profits = [l.margins.net_profit for l in listings if l.margins]
        margins = [l.margins.margin_pct for l in listings if l.margins]
        opps = sum(1 for l in listings if "High" in l.opportunity)
        ratings = [l.rating for l in listings if l.rating]
        reviews = [l.reviews for l in listings if l.reviews]
        cost = listings[0].our_cost if listings else None
        trend = listings[0].trend if listings else "→"

        avg_p = round(sum(prices) / len(prices), 2) if prices else None
        min_p = min(prices) if prices else None
        sug_p = round(avg_p * 0.95, 2) if avg_p else None
        best_prof = max(profits) if profits else None
        best_marg = margins[profits.index(best_prof)] if profits and margins else None
        avg_rat = round(sum(ratings) / len(ratings), 1) if ratings else None
        avg_rev = round(sum(reviews) / len(reviews)) if reviews else None

        best_listing = max(listings, key=lambda l: l.margins.net_profit if l.margins else -float('inf'))
        best_decision = best_listing.margins.decision if best_listing.margins else "—"
        best_dec_bg = best_listing.margins.decision_bg if best_listing.margins else "FFFFFF"

        bg = C["alt_row"] if row % 2 == 0 else "FFFFFF"
        row_vals = [product, weight_variant, cost, len(listings), min_p, avg_p, sug_p,
                    best_prof, best_marg, opps, avg_rat, avg_rev, trend, best_decision]

        for ci, val in enumerate(row_vals, 1):
            col_name = ov_cols[ci - 1][0]
            cell = ws.cell(row, ci, val)
            cell.alignment = Alignment(horizontal="center" if ci > 2 else "left", vertical="center")
            cell.border = thin()

            if col_name == "Best Decision":
                cell.fill = PatternFill("solid", start_color=best_dec_bg)
                cell.font = Font(name="Arial", size=9, bold=True)
            elif col_name == "Best Margin":
                cell.fill = PatternFill("solid", start_color=bg)
                cell.font = Font(name="Arial", size=9, bold=True, color=margin_color(val))
            elif col_name == "Best Profit":
                cell.fill = PatternFill("solid", start_color=bg)
                col = C["green"] if isinstance(val, (int, float)) and val > 0 else C["red"]
                cell.font = Font(name="Arial", size=9, bold=True, color=col)
            else:
                cell.fill = PatternFill("solid", start_color=bg)
                cell.font = Font(name="Arial", size=9)

        row += 1

    ws.freeze_panes = "A4"

def export_market_json(all_data: dict[str, list[Listing]],
                       sheet_order: list[str], timestamp: str) -> None:
    market: dict = {}
    seasonality = detect_seasonality()

    for label in sheet_order:
        listings = all_data.get(label, [])
        if not listings:
            continue

        product, weight_variant = label.split(" – ")

        if "kg" in weight_variant:
            weight_g = int(float(weight_variant.replace("kg", "")) * 1000)
        else:
            weight_g = int(weight_variant.replace("g", ""))

        prices = [l.price for l in listings]
        if not prices:
            continue

        premium = [
            l for l in listings
            if (l.rating or 0) >= PREMIUM_RATING
            and (l.reviews or 0) >= PREMIUM_REVIEWS
        ]
        is_premium = len(premium) >= MIN_PREMIUM_COUNT
        ref_listings = premium if is_premium else listings
        ref_prices = [l.price for l in ref_listings]

        sellers = [
            {
                "brand": (l.brand or "")[:40],
                "title": (l.title or "")[:60],
                "price": l.price,
                "rating": l.rating,
                "reviews": l.reviews,
                "trend": l.trend,
            }
            for l in sorted(ref_listings, key=lambda x: x.reviews or 0, reverse=True)[:8]
        ]

        market.setdefault(product, {})[str(weight_g)] = {
            "avg": round(sum(ref_prices) / len(ref_prices)),
            "min": round(min(ref_prices)),
            "max": round(max(ref_prices)),
            "suggested": round(sum(ref_prices) / len(ref_prices) * 0.95),
            "count": len(ref_prices),
            "premium_count": len(premium),
            "is_premium": is_premium,
            "sellers": sellers,
            "trend": listings[0].trend if listings else "→",
            "seasonality": seasonality.get(product, {}),
            "fetched_at": timestamp,
        }

    with open("market_prices.json", "w", encoding="utf-8") as f:
        json.dump(market, f, indent=2, ensure_ascii=False)
    log(f"\n📦 market_prices.json saved → open the HTML tool to use live prices!")

# ═══════════════════════════════════════════════════════════════════════════════
# MAIN
# ═══════════════════════════════════════════════════════════════════════════════

def main() -> None:
    if not API_KEY:
        raise SystemExit("❌ SERPAPI_KEY not set in environment / .env file")

    timestamp = datetime.now().strftime("%d %b %Y, %I:%M %p")
    file_stamp = datetime.now().strftime("%Y-%m-%d_%H-%M")
    xlsx_path = f"Dry_Fruits_Market_{file_stamp}.xlsx"

    tasks: list[tuple[str, str, str]] = []
    sheet_order: list[str] = []
    for product, queries in SKUS.items():
        for query in queries:
            weight_variant = query.split()[-1]
            label = f"{product} – {weight_variant}"
            tasks.append((label, product, query))
            sheet_order.append(label)

    log(f"🚀 Fetching {len(tasks)} SKUs (up to {MAX_WORKERS} parallel)…\n")
    t0 = time.time()
    all_data = fetch_all(tasks)
    elapsed = round(time.time() - t0, 1)
    log(f"\n⏱️ Done in {elapsed}s\n")

    # Save price history
    save_price_history(all_data, timestamp)
    
    # Check for price drops
    check_price_drops(all_data)
    
    # Detect seasonality
    detect_seasonality()

    # Excel workbook
    wb = Workbook()
    write_dashboard_sheet(wb, all_data, sheet_order, timestamp)
    write_overview_sheet(wb, all_data, sheet_order, timestamp)
    for label in sheet_order:
        write_sku_sheet(wb, label, all_data.get(label, []), timestamp)

    wb.save(xlsx_path)
    log(f"✅ Excel saved → '{xlsx_path}'")

    # JSON for HTML tool
    export_market_json(all_data, sheet_order, timestamp)
    
    # Google Sheets export (optional)
    export_to_google_sheets(all_data)

if __name__ == "__main__":
    main()