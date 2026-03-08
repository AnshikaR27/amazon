"""
Pooja Dry Fruit — Amazon.in Market Scraper
===========================================
Features:
- Competitor price tracking with history
- Seasonality detection + seasonality.json export for HTML tool
- Excel exports (3 sheets)
- Price drop alerts
- Trend analysis
"""

from __future__ import annotations

import json
import math
import os
import re
import threading
import time
import csv
import smtplib
from email.mime.text import MIMEText
from datetime import datetime
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from typing import Optional
from dotenv import load_dotenv
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from serpapi import GoogleSearch

load_dotenv()
API_KEY = os.getenv("SERPAPI_KEY")

EMAIL_FROM     = os.getenv("EMAIL_FROM", "")
EMAIL_TO       = os.getenv("EMAIL_TO", "")
EMAIL_PASSWORD = os.getenv("EMAIL_PASSWORD", "")

# ═══════════════════════════════════════════════════════════════════════════════
# CONFIG
# ═══════════════════════════════════════════════════════════════════════════════

COST_PER_KG: dict[str, Optional[int]] = {
    "Cashew":          920,
    "Almond":          870,
    "Raisins":         460,
    "Pistachio":      1080,
    "Anjeer":          930,
    "Walnuts":        1420,
    "Dried Dates":     220,
    "Dried Apricots":  400,
    "Makhana":        1100,
}

GST_ON_FEES = 0.18

def referral_rate(price: float) -> float:
    if price <= 300:  return 0.00
    if price <= 500:  return 0.06
    if price <= 1000: return 0.08
    return 0.09

def closing_fee(price: float) -> float:
    if price <= 500:  return 13
    if price <= 1000: return 26
    return 71

def easy_ship_fee(weight_g: float) -> float:
    if weight_g <= 500:  return 65
    if weight_g <= 1000: return 85
    if weight_g <= 2000: return 122
    if weight_g <= 5000:
        return 122 + 34 * math.ceil((weight_g - 2000) / 1000)
    return 122 + 34 * 3 + 18 * math.ceil((weight_g - 5000) / 1000)

def market_position_label(price: float, market_avg: Optional[float]) -> tuple[str, str]:
    if not market_avg:
        return "—", "FFFFFF"
    if price <= market_avg * 0.95:
        return "🔽 Below market", "E9F7EF"
    if price <= market_avg * 1.05:
        return "✓ At market", "F0F4F8"
    if price <= market_avg * 1.15:
        return "↑ Above average", "FFF9E6"
    return "⚠️ Above highest", "FDEDEC"

SKUS: dict[str, list[str]] = {
    "Cashew":         ["cashew nuts 100g", "cashew nuts 200g", "cashew nuts 250g", "cashew nuts 500g", "cashew nuts 1kg"],
    "Almond":         ["almonds 100g", "almonds 200g", "almonds 250g", "almonds 500g", "almonds 1kg"],
    "Raisins":        ["raisins 100g", "raisins 200g", "raisins 250g", "raisins 500g", "raisins 1kg"],
    "Pistachio":      ["pistachios 100g", "pistachios 200g", "pistachios 250g", "pistachios 500g", "pistachios 1kg"],
    "Anjeer":         ["anjeer dry figs 100g", "anjeer dry figs 200g", "anjeer dry figs 250g", "anjeer dry figs 500g", "anjeer dry figs 1kg"],
    "Walnuts":        ["walnuts 100g", "walnuts 200g", "walnuts 250g", "walnuts 500g", "walnuts 1kg"],
    "Dried Dates":    ["dried dates khajoor 100g", "dried dates khajoor 200g", "dried dates khajoor 250g", "dried dates khajoor 500g", "dried dates khajoor 1kg",
                       "chhuhara 250g", "kharak dry dates 250g", "dry yellow dates 250g"],
    "Dried Apricots": ["dried apricots khubani 100g", "dried apricots khubani 200g", "dried apricots khubani 250g", "dried apricots khubani 500g", "dried apricots khubani 1kg",
                       "khurmani dry fruit 250g", "badam bor 250g"],
    "Makhana":        ["makhana fox nut 100g", "makhana fox nut 200g", "makhana fox nut 250g", "makhana fox nut 500g", "makhana fox nut 1kg",
                       "lotus seeds 250g", "foxnuts 250g"],
}

PRODUCT_KEYWORDS: dict[str, list[str]] = {
    "Cashew":         ["cashew", "kaju"],
    "Almond":         ["almond", "badam"],
    "Raisins":        ["raisin", "kishmish", "kismis"],
    "Pistachio":      ["pistachio", "pista"],
    "Anjeer":         ["anjeer", "fig"],
    "Walnuts":        ["walnut", "akhrot"],
    "Dried Dates":    ["chhuara", "chhuhara", "dried date", "dry date", "khajoor", "date", "kharak", "yellow date"],
    "Dried Apricots": ["apricot", "jardalu", "khubani", "khurmani", "badam bor"],
    "Makhana":        ["makhana", "fox nut", "foxnut", "lotus seed", "phool makhana"],
}

COMBO_SIGNALS = [
    "combo", "variety", "assorted", "mix pack", "mixed pack",
    "gift pack", "gift set", "hamper", "pack of", "set of",
    "multipack", "multi pack", "x2", "x3", "x4", "x5",
    "2 pack", "3 pack", "4 pack", "5 pack",
    "2pack", "3pack", "4pack", "5pack",
]

PREMIUM_RATING    = 4.0
PREMIUM_REVIEWS   = 250
MIN_PREMIUM_COUNT = 3

MAX_WORKERS = 4
MAX_RETRIES = 3
RETRY_DELAY = 2

# ═══════════════════════════════════════════════════════════════════════════════
# DATA CLASSES
# ═══════════════════════════════════════════════════════════════════════════════

@dataclass
class Fees:
    referral_fee:  float
    referral_rate: float
    closing_fee:   float
    gst_on_fees:   float
    easy_ship:     float
    total_fees:    float
    total_cost:    float
    min_price:     float
    market_pos:    str = ""
    market_bg:     str = "FFFFFF"

@dataclass
class Listing:
    brand:          str
    title:          str
    weight_g:       Optional[float]
    price:          float
    price_per_100g: Optional[float]
    our_cost:       Optional[float]
    fees:           Optional[Fees]
    rating:         Optional[float]
    reviews:        Optional[int]
    is_prime:       bool
    opportunity:    str
    asin:           Optional[str]
    url:            str
    trend:          str = "→"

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

def calc_fees(price: float, cost: Optional[float], weight_g: float,
              market_avg: Optional[float] = None) -> Optional[Fees]:
    """
    FIX Bug 2: Break-even (min_price) now uses iterative convergence
    matching the HTML tool's compute() exactly, instead of the old
    closed-form approximation that gave wrong results when cost and
    break-even span different fee brackets (e.g. Cashew was ₹25 off).
    """
    if cost is None or price <= 0:
        return None

    rate  = referral_rate(price)
    ref   = round(price * rate, 2)
    close = closing_fee(price)
    ship  = easy_ship_fee(weight_g)

    fees_pre_gst = ref + close + ship
    gst          = round(fees_pre_gst * GST_ON_FEES, 2)
    total_fees   = round(fees_pre_gst + gst, 2)
    total_cost   = round(cost + total_fees, 2)

    # Iterative break-even — same logic as HTML tool's compute()
    bep = cost + ship * (1 + GST_ON_FEES) + 20
    for _ in range(60):
        fees_at_bep = (bep * referral_rate(bep) + closing_fee(bep) + ship) * (1 + GST_ON_FEES)
        next_bep    = cost + fees_at_bep
        if abs(next_bep - bep) < 0.5:
            bep = next_bep
            break
        bep = bep + (next_bep - bep) * 0.5
    min_p = math.ceil(bep)

    pos_label, pos_bg = market_position_label(price, market_avg)

    return Fees(
        referral_fee  = ref,
        referral_rate = rate,
        closing_fee   = close,
        gst_on_fees   = gst,
        easy_ship     = ship,
        total_fees    = total_fees,
        total_cost    = total_cost,
        min_price     = min_p,
        market_pos    = pos_label,
        market_bg     = pos_bg,
    )

def opportunity_score(rating: Optional[float], reviews: Optional[int],
                      price: Optional[float], avg_price: Optional[float]) -> str:
    score = 0
    if rating  and rating  < 4.0:                        score += 2
    if reviews and reviews < 500:                        score += 2
    if price and avg_price and price > avg_price * 1.05: score += 2
    if score >= 4: return "🔥 High"
    if score >= 2: return "⚡ Medium"
    return "— Low"

# ═══════════════════════════════════════════════════════════════════════════════
# PRICE HISTORY
# ═══════════════════════════════════════════════════════════════════════════════

def save_price_history(all_data: dict[str, list[Listing]], timestamp: str) -> None:
    history_file = Path("price_history.csv")
    file_exists  = history_file.exists()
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
                timestamp, product, weight,
                min(prices), round(sum(prices) / len(prices), 2), max(prices), len(listings)
            ])
    log("📊 Price history saved to price_history.csv")

def detect_price_trend(product: str, weight: str) -> str:
    history_file = Path("price_history.csv")
    if not history_file.exists():
        return "→"
    try:
        with open(history_file, 'r') as f:
            rows = list(csv.DictReader(f))
        product_rows = [r for r in rows if r['Product'] == product and r['Weight'] == weight]
        if len(product_rows) < 2:
            return "→"
        # Parse dates properly — string sort would give wrong order
        product_rows.sort(key=lambda x: datetime.strptime(x['Date'], "%d %b %Y, %I:%M %p"))
        recent_avg   = float(product_rows[-1]['Avg Price'])
        previous_avg = float(product_rows[-2]['Avg Price'])
        if recent_avg > previous_avg * 1.02:   return "📈"
        elif recent_avg < previous_avg * 0.98: return "📉"
        return "→"
    except Exception as e:
        log(f"⚠️ Trend detection error: {e}")
        return "→"

def check_price_drops(all_data: dict[str, list[Listing]]) -> None:
    alert_file = Path("previous_prices.json")
    previous   = json.loads(alert_file.read_text()) if alert_file.exists() else {}
    current    = {}
    alerts     = []
    for label, listings in all_data.items():
        if not listings:
            continue
        product, weight = label.split(" – ")
        prices = [l.price for l in listings]
        key    = f"{product}_{weight}"
        current[key] = {'avg': sum(prices) / len(prices), 'min': min(prices)}
        if key in previous:
            drop = previous[key]['min'] - min(prices)
            if drop > 20:
                alerts.append(f"⚠️ {product} {weight} dropped by ₹{drop:.0f} to ₹{min(prices)}!")
    if alerts and EMAIL_FROM and EMAIL_TO:
        send_email_alert(alerts)
    elif alerts:
        log("\n".join(alerts))
    alert_file.write_text(json.dumps(current))

def send_email_alert(alerts: list[str]) -> None:
    if not all([EMAIL_FROM, EMAIL_TO, EMAIL_PASSWORD]):
        return
    try:
        msg            = MIMEText("\n".join(alerts))
        msg['Subject'] = '🚨 Price Drop Alert - Pooja Dry Fruits'
        msg['From']    = EMAIL_FROM
        msg['To']      = EMAIL_TO
        with smtplib.SMTP('smtp.gmail.com', 587) as server:
            server.starttls()
            server.login(EMAIL_FROM, EMAIL_PASSWORD)
            server.send_message(msg)
        log(f"📧 Alert email sent to {EMAIL_TO}")
    except Exception as e:
        log(f"⚠️ Failed to send email: {e}")

# ═══════════════════════════════════════════════════════════════════════════════
# SEASONALITY
# ═══════════════════════════════════════════════════════════════════════════════

def build_and_export_seasonality(all_data: dict[str, list[Listing]]) -> None:
    history_file = Path("price_history.csv")
    seasonality: dict[str, dict] = {}

    if history_file.exists():
        try:
            with open(history_file, 'r') as f:
                rows = list(csv.DictReader(f))
            from collections import defaultdict
            monthly: dict[str, dict[int, list[float]]] = defaultdict(lambda: defaultdict(list))
            for row in rows:
                try:
                    month   = datetime.strptime(row['Date'], "%d %b %Y, %I:%M %p").month
                    product = row['Product']
                    avg     = float(row['Avg Price'])
                    monthly[product][month].append(avg)
                except Exception:
                    continue
            for product, months in monthly.items():
                if not months:
                    continue
                month_avgs  = {m: sum(vals) / len(vals) for m, vals in months.items()}
                best_month  = max(month_avgs, key=month_avgs.get)
                worst_month = min(month_avgs, key=month_avgs.get)
                seasonality[product] = {
                    "best_month": best_month, "worst_month": worst_month,
                    "note": f"Based on {sum(len(v) for v in months.values())} data points"
                }
            log(f"📆 Seasonality built from price history ({len(seasonality)} products)")
        except Exception as e:
            log(f"⚠️ Could not build seasonality from history: {e}")

    if not seasonality:
        for product in COST_PER_KG:
            seasonality[product] = {
                "best_month": -1, "worst_month": -1,
                "note": "Not enough history yet — run scraper monthly to build data"
            }
        log("📆 Seasonality placeholder written (run monthly to build real data)")

    with open("seasonality.json", "w", encoding="utf-8") as f:
        json.dump(seasonality, f, indent=2, ensure_ascii=False)
    log("📦 seasonality.json saved")

# ═══════════════════════════════════════════════════════════════════════════════
# FETCHING
# ═══════════════════════════════════════════════════════════════════════════════

def fetch_listings(product: str, query: str) -> list[Listing]:
    target_g = extract_weight_g(query)
    keywords = PRODUCT_KEYWORDS.get(product, [])

    params = {
        "engine":        "amazon",
        "amazon_domain": "amazon.in",
        "k":             query,
        "api_key":       API_KEY,
        "num":           20,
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

            # Pass 1: filter qualifying items
            raw_qualified = []
            for item in items:
                if item.get("is_sponsored"):
                    continue
                title    = item.get("title", "")
                price    = clean_price(item.get("price"))
                weight_g = extract_weight_g(title)

                if not weights_match(weight_g, target_g):
                    continue

                title_lower = title.lower()
                if keywords and not any(kw in title_lower for kw in keywords):
                    continue

                if any(sig in title_lower for sig in COMBO_SIGNALS):
                    continue

                if not price:
                    continue

                raw_qualified.append(item)

            # avg_price from FILTERED listings only (not raw SerpAPI dump)
            filtered_prices = [clean_price(i.get("price")) for i in raw_qualified]
            valid_prices    = [p for p in filtered_prices if p]
            avg_price       = sum(valid_prices) / len(valid_prices) if valid_prices else None

            # Pass 2: build Listing objects with correct avg_price
            listings: list[Listing] = []
            for item in raw_qualified:
                title         = item.get("title", "")
                price         = clean_price(item.get("price"))
                weight_g      = extract_weight_g(title)
                actual_weight = weight_g or target_g
                cost          = cost_for_weight(product, actual_weight)
                weight_str    = f"{int(actual_weight)}g" if actual_weight < 1000 else f"{int(actual_weight/1000)}kg"
                trend         = detect_price_trend(product, weight_str)
                fees          = calc_fees(price, cost, actual_weight, avg_price)
                p100g         = round(price / actual_weight * 100, 2) if actual_weight else None
                brand         = (item.get("brand") or title.split("|")[0].split(",")[0]).strip()[:40]
                asin          = item.get("asin")

                listings.append(Listing(
                    brand          = brand,
                    title          = title[:80],
                    weight_g       = actual_weight,
                    price          = price,
                    price_per_100g = p100g,
                    our_cost       = cost,
                    fees           = fees,
                    rating         = item.get("rating"),
                    reviews        = item.get("reviews"),
                    is_prime       = bool(item.get("is_prime")),
                    opportunity    = opportunity_score(item.get("rating"), item.get("reviews"), price, avg_price),
                    asin           = asin,
                    url            = item.get("url") or (f"https://www.amazon.in/dp/{asin}" if asin else ""),
                    trend          = trend,
                ))

            # Deduplicate by ASIN within this query's results
            seen_asins: set[str] = set()
            deduped: list[Listing] = []
            for lst in listings:
                key = lst.asin or lst.title[:40]
                if key not in seen_asins:
                    seen_asins.add(key)
                    deduped.append(lst)

            deduped.sort(key=lambda x: x.price_per_100g or float("inf"))
            return deduped

        except Exception as exc:
            if attempt < MAX_RETRIES:
                log(f"   ⚠️ Attempt {attempt} failed for '{query}': {exc}. Retrying…")
            else:
                log(f"   ❌ All retries failed for '{query}': {exc}")
                return []

    return []


def fetch_all(tasks: list[tuple[str, str, str]]) -> dict[str, list[Listing]]:
    """
    FIX Bug 1: Multiple queries for the same label (e.g. 'Dried Dates – 250g'
    from 'chhuhara 250g', 'kharak dry dates 250g', 'dried dates khajoor 250g')
    were silently overwriting each other in results dict — whichever thread
    finished last won. Now results are MERGED per label, then deduplicated by
    ASIN across all queries for that label.
    """
    # Collect all raw results per label (may have duplicates across queries)
    raw: dict[str, list[Listing]] = {}

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        future_map = {
            pool.submit(fetch_listings, product, query): (label, product, query)
            for label, product, query in tasks
        }
        for future in as_completed(future_map):
            label, product, query = future_map[future]
            try:
                listings = future.result()
                # MERGE into existing results instead of overwriting
                raw.setdefault(label, []).extend(listings)
                log(f"   ✅ {label} [{query}]: {len(listings)} listings")
            except Exception as exc:
                log(f"   ❌ {label} [{query}]: {exc}")
                raw.setdefault(label, [])

    # Deduplicate across all queries for the same label, then re-sort
    results: dict[str, list[Listing]] = {}
    for label, listings in raw.items():
        seen: set[str] = set()
        deduped: list[Listing] = []
        for lst in listings:
            key = lst.asin or lst.title[:40]
            if key not in seen:
                seen.add(key)
                deduped.append(lst)
        deduped.sort(key=lambda x: x.price_per_100g or float("inf"))
        results[label] = deduped
        log(f"   📦 {label}: {len(deduped)} unique listings after merge")

    return results

# ═══════════════════════════════════════════════════════════════════════════════
# EXCEL EXPORTS
# ═══════════════════════════════════════════════════════════════════════════════

C = {
    "header_bg": "2E4057", "header_fg": "FFFFFF",
    "alt_row":   "F9FBFD", "green":     "1A7A4A",
    "orange":    "D4730A", "red":       "C0392B",
    "border":    "C5D0DC", "green_bg":  "E9F7EF",
    "yellow_bg": "FFF9E6", "red_bg":    "FDEDEC",
}

def thin(color: str = C["border"]) -> Border:
    s = Side(style="thin", color=color)
    return Border(left=s, right=s, top=s, bottom=s)

def header_cell(cell, text: str) -> None:
    cell.value     = text
    cell.font      = Font(name="Arial", bold=True, color=C["header_fg"], size=10)
    cell.fill      = PatternFill("solid", start_color=C["header_bg"])
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    cell.border    = thin()

DETAIL_COLS = [
    ("Brand / Seller", 20), ("Product Title", 40), ("Weight (g)", 10),
    ("Price (₹)", 11),      ("Per 100g (₹)", 12),  ("Our Cost (₹)", 11),
    ("Referral Fee (₹)", 13), ("Closing Fee (₹)", 12), ("Easy Ship (₹)", 12),
    ("GST on Fees (₹)", 13), ("Total Fees (₹)", 12),  ("Total Cost (₹)", 12),
    ("Break-even (₹)", 13),  ("Market Position", 18),
    ("Rating", 8),            ("Reviews", 10),          ("Prime", 7),
    ("Opportunity", 13),      ("Trend", 6),              ("ASIN", 14),
    ("Product Link", 42),
]

def listing_to_row(l: Listing) -> list:
    f = l.fees
    return [
        l.brand, l.title, l.weight_g, l.price, l.price_per_100g, l.our_cost,
        f.referral_fee if f else None,
        f.closing_fee  if f else None,
        f.easy_ship    if f else None,
        f.gst_on_fees  if f else None,
        f.total_fees   if f else None,
        f.total_cost   if f else None,
        f.min_price    if f else None,
        f.market_pos   if f else None,
        l.rating, l.reviews,
        "✓" if l.is_prime else "✗",
        l.opportunity, l.trend, l.asin, l.url,
    ]

def write_sku_sheet(wb: Workbook, label: str, listings: list[Listing], timestamp: str) -> None:
    ws    = wb.create_sheet(title=label[:31])
    ncols = len(DETAIL_COLS)

    ws.merge_cells(f"A1:{get_column_letter(ncols)}1")
    t           = ws["A1"]
    t.value     = f"🌰 {label} — Amazon.in | {timestamp}"
    t.font      = Font(name="Arial", bold=True, size=12, color=C["header_bg"])
    t.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 28

    for ci, (name, width) in enumerate(DETAIL_COLS, 1):
        header_cell(ws.cell(2, ci), name)
        ws.column_dimensions[get_column_letter(ci)].width = width
    ws.row_dimensions[2].height = 35

    for ri, listing in enumerate(listings, 3):
        bg       = C["alt_row"] if ri % 2 == 0 else "FFFFFF"
        row_data = listing_to_row(listing)
        for ci, value in enumerate(row_data, 1):
            cell           = ws.cell(ri, ci, value)
            cell.alignment = Alignment(vertical="center", wrap_text=(ci == 2))
            cell.border    = thin()
            col_name       = DETAIL_COLS[ci - 1][0]
            if col_name == "Market Position" and listing.fees:
                cell.fill = PatternFill("solid", start_color=listing.fees.market_bg)
                cell.font = Font(name="Arial", size=9, bold=True)
            elif col_name == "Opportunity":
                opp_bg    = C["green_bg"] if "High" in str(value) else C["yellow_bg"] if "Medium" in str(value) else "FFFFFF"
                cell.fill = PatternFill("solid", start_color=opp_bg)
                cell.font = Font(name="Arial", size=9, bold="High" in str(value))
            else:
                cell.fill = PatternFill("solid", start_color=bg)
                cell.font = Font(name="Arial", size=9)

    ws.freeze_panes = "A3"

def write_dashboard_sheet(wb: Workbook, all_data: dict[str, list[Listing]],
                          sheet_order: list[str], timestamp: str) -> None:
    ws       = wb.active
    ws.title = "📊 MARKET DASHBOARD"

    ws.merge_cells("A1:M1")
    t           = ws["A1"]
    t.value     = f"🌰 DRY FRUIT MARKET DASHBOARD — {timestamp}"
    t.font      = Font(name="Arial", bold=True, size=13, color=C["header_bg"])
    t.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 30

    ws.merge_cells("A2:M2")
    ws["A2"].value = (
        "Referral: 0% (≤₹300) / 6% (≤₹500) / 8% (≤₹1000) / 9% (>₹1000)  |  "
        "Closing: ₹13 (≤₹500) / ₹26 (≤₹1000) / ₹71 (>₹1000)  |  "
        "Easy Ship: ₹65/85/122  |  📈 Rising  📉 Falling"
    )
    ws["A2"].font      = Font(name="Arial", italic=True, size=9, color="888888")
    ws["A2"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[2].height = 18

    dash_cols = [
        ("Product", 16), ("Weight", 8),      ("Our Cost", 10), ("Cheapest", 11),
        ("Average", 11), ("Highest", 11),     ("Break-even", 12), ("Market Pos", 18),
        ("Ref Fee", 8),  ("Closing", 8),      ("Ship", 8),     ("Opportunity", 13),
        ("Trend", 6),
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
        prices    = [l.price for l in listings]
        avg_price = sum(prices) / len(prices) if prices else 0
        best      = min(listings, key=lambda l: abs(l.price - avg_price))
        f         = best.fees

        row_vals = [
            product, weight_variant, best.our_cost,
            round(min(prices)), round(avg_price), round(max(prices)),
            round(f.min_price) if f else None,
            f.market_pos       if f else "—",
            f.referral_fee     if f else None,
            f.closing_fee      if f else None,
            f.easy_ship        if f else None,
            best.opportunity,
            best.trend,
        ]
        bg = f.market_bg if f else "FFFFFF"
        for ci, val in enumerate(row_vals, 1):
            cell           = ws.cell(row, ci, val)
            cell.fill      = PatternFill("solid", start_color=bg if ci == 8 else (C["alt_row"] if row % 2 == 0 else "FFFFFF"))
            cell.alignment = Alignment(horizontal="center" if ci > 2 else "left", vertical="center")
            cell.border    = thin()
            cell.font      = Font(name="Arial", size=9, bold=(ci == 8))
        row += 1

    ws.freeze_panes = "A4"

def write_overview_sheet(wb: Workbook, all_data: dict[str, list[Listing]],
                         sheet_order: list[str], timestamp: str) -> None:
    ws = wb.create_sheet(title="📊 Market Overview")

    ws.merge_cells("A1:K1")
    t           = ws["A1"]
    t.value     = f"🌰 Dry Fruit — Market Overview | {timestamp}"
    t.font      = Font(name="Arial", bold=True, size=13, color=C["header_bg"])
    t.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 30

    ov_cols = [
        ("Product", 16), ("Weight", 10),   ("Our Cost", 12), ("Listings", 9),
        ("Min (₹)", 12), ("Avg (₹)", 12),  ("Max (₹)", 12),  ("Break-even (₹)", 14),
        ("🔥 Opps", 10), ("Avg Rating", 11), ("Trend", 6),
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
        prices    = [l.price for l in listings]
        opps      = sum(1 for l in listings if "High" in l.opportunity)
        ratings   = [l.rating for l in listings if l.rating]
        cost      = listings[0].our_cost if listings else None
        trend     = listings[0].trend    if listings else "→"
        breakeven = listings[0].fees.min_price if listings and listings[0].fees else None

        bg       = C["alt_row"] if row % 2 == 0 else "FFFFFF"
        row_vals = [
            product, weight_variant, cost, len(listings),
            round(min(prices)) if prices else None,
            round(sum(prices) / len(prices)) if prices else None,
            round(max(prices)) if prices else None,
            round(breakeven) if breakeven else None,
            opps,
            round(sum(ratings) / len(ratings), 1) if ratings else None,
            trend,
        ]
        for ci, val in enumerate(row_vals, 1):
            cell           = ws.cell(row, ci, val)
            cell.alignment = Alignment(horizontal="center" if ci > 2 else "left", vertical="center")
            cell.border    = thin()
            cell.fill      = PatternFill("solid", start_color=bg)
            cell.font      = Font(name="Arial", size=9)
        row += 1

    ws.freeze_panes = "A4"

# ═══════════════════════════════════════════════════════════════════════════════
# JSON EXPORT for HTML tool
# ═══════════════════════════════════════════════════════════════════════════════

def export_market_json(all_data: dict[str, list[Listing]],
                       sheet_order: list[str], timestamp: str) -> None:
    market: dict = {}

    for label in sheet_order:
        listings = all_data.get(label, [])
        if not listings:
            continue

        product, weight_variant = label.split(" – ")
        weight_g = int(float(weight_variant.replace("kg", "")) * 1000) if "kg" in weight_variant \
                   else int(weight_variant.replace("g", ""))

        prices = [l.price for l in listings]
        if not prices:
            continue

        premium      = [l for l in listings if (l.rating or 0) >= PREMIUM_RATING
                                             and (l.reviews or 0) >= PREMIUM_REVIEWS]
        is_premium   = len(premium) >= MIN_PREMIUM_COUNT
        ref_listings = premium if is_premium else listings
        ref_prices   = [l.price for l in ref_listings]

        sellers = [
            {
                "brand":   (l.brand or "")[:40],
                "title":   (l.title or "")[:60],
                "price":   l.price,
                "rating":  l.rating,
                "reviews": l.reviews,
                "trend":   l.trend,
            }
            for l in sorted(ref_listings, key=lambda x: x.reviews or 0, reverse=True)[:8]
        ]

        market.setdefault(product, {})[str(weight_g)] = {
            "avg":           round(sum(ref_prices) / len(ref_prices)),
            "min":           round(min(ref_prices)),
            "max":           round(max(ref_prices)),
            "suggested":     round(sum(ref_prices) / len(ref_prices) * 0.95),
            "count":         len(ref_prices),
            "premium_count": len(premium),
            "is_premium":    is_premium,
            "sellers":       sellers,
            "trend":         listings[0].trend if listings else "→",
            "fetched_at":    timestamp,
        }

    with open("market_prices.json", "w", encoding="utf-8") as f:
        json.dump(market, f, indent=2, ensure_ascii=False)
    log("\n📦 market_prices.json saved → open the HTML tool to use live prices!")

# ═══════════════════════════════════════════════════════════════════════════════
# MAIN
# ═══════════════════════════════════════════════════════════════════════════════

def main() -> None:
    if not API_KEY:
        raise SystemExit("❌ SERPAPI_KEY not set in environment / .env file")

    timestamp  = datetime.now().strftime("%d %b %Y, %I:%M %p")
    file_stamp = datetime.now().strftime("%Y-%m-%d_%H-%M")
    xlsx_path  = f"Dry_Fruits_Market_{file_stamp}.xlsx"

    # Build tasks + deduplicated sheet_order
    # FIX: sheet_order must only contain UNIQUE labels so Excel sheets
    # aren't duplicated and JSON keys aren't overwritten
    tasks:       list[tuple[str, str, str]] = []
    sheet_order: list[str]                  = []
    seen_labels: set[str]                   = set()

    for product, queries in SKUS.items():
        for query in queries:
            wg = extract_weight_g(query)
            if wg is None:
                continue
            weight_variant = f"{int(wg)}g" if wg < 1000 else f"{int(wg // 1000)}kg"
            label          = f"{product} – {weight_variant}"
            tasks.append((label, product, query))   # ALL queries run (merged in fetch_all)
            if label not in seen_labels:             # sheet_order has each label only once
                sheet_order.append(label)
                seen_labels.add(label)

    log(f"🚀 Fetching {len(tasks)} queries across {len(sheet_order)} unique SKUs (up to {MAX_WORKERS} parallel)…\n")
    t0       = time.time()
    all_data = fetch_all(tasks)
    elapsed  = round(time.time() - t0, 1)
    log(f"\n⏱️ Done in {elapsed}s\n")

    save_price_history(all_data, timestamp)
    check_price_drops(all_data)
    build_and_export_seasonality(all_data)

    wb = Workbook()
    write_dashboard_sheet(wb, all_data, sheet_order, timestamp)
    write_overview_sheet(wb, all_data, sheet_order, timestamp)
    for label in sheet_order:
        write_sku_sheet(wb, label, all_data.get(label, []), timestamp)
    wb.save(xlsx_path)
    log(f"✅ Excel saved → '{xlsx_path}'")

    export_market_json(all_data, sheet_order, timestamp)

if __name__ == "__main__":
    main()