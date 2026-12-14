"""Realistic ways people write a price, checked against what the reader should take from them (code only, no model).

    python3 learn/reader_cases.py

Each case: (message, quantity on the table, expected unit price | 'ask' when several prices | None when no price).
The product on the table is S027 (list price ₹699)."""
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent.parent / "kit")]
import api  # noqa: E402
import reader  # noqa: E402

CASES = [
    # plain digits and currency forms
    ("600", 1, 600), ("₹600", 1, 600), ("Rs 600", 1, 600), ("Rs. 600", 1, 600), ("rs.600", 1, 600), ("INR 600", 1, 600),
    ("600 rupees", 1, 600), ("600 rs", 1, 600), ("600/-", 1, 600), ("₹600/-", 1, 600), ("600 bucks", 1, 600),
    ("₹ 1,200 for both", 2, 600), ("1,200 total", 2, 600), ("600.00", 1, 600), ("599.50", 1, 600), ("600!!!", 1, 600),
    ("can you do 600?", 1, 600), ("600 final", 1, 600), ("600 and not a rupee more", 1, 600), ("my budget is 600", 1, 600),
    ("i can pay 600 max", 1, 600), ("how about 600", 1, 600), ("600???", 1, 600), ("  600  ", 1, 600),
    # k notation
    ("1.2k for both", 2, 600), ("1.2k", 2, 600), ("1k", 1, 1000), ("0.6k", 1, 600), ("1.2 k for the two", 2, 600),
    # English words
    ("six hundred", 1, 600), ("Six Hundred", 1, 600), ("six hundred rupees", 1, 600), ("hundred and twenty one", 1, 121),
    ("one hundred and twenty one", 1, 121), ("eight hundred and twenty one", 1, 821), ("eight hundred twenty one", 1, 821),
    ("five hundred fifty", 1, 550), ("five hundred and fifty", 1, 550), ("twelve hundred for both", 2, 600),
    ("one thousand two hundred for both", 2, 600), ("a thousand two hundred for both", 2, 600), ("six-hundred", 1, 600),
    ("sixty", 1, 60), ("fifty", 1, 50), ("eighteen fifty for both", 2, 925), ("two thousand for both", 2, 1000),
    # hybrid words and digits
    ("eight hundred and 21", 1, 821), ("8 hundred", 1, 800), ("8 hundred and 21", 1, 821), ("1 thousand 200 for both", 2, 600),
    ("1 thousand and 200 for both", 2, 600), ("6 sau", 1, 600), ("12 sau for both", 2, 600),
    # Hindi and Hinglish
    ("chhe sau", 1, 600), ("paanch sau", 1, 500), ("saade paanch sau", 1, 550), ("saade chhe sau", 1, 650),
    ("sava paanch sau", 1, 525), ("paune saat sau", 1, 675), ("dedh hazaar for both", 2, 750), ("dhai sau", 1, 250),
    ("barah sau mein dono", 2, 600), ("do shirt barah sau mein", 1, 600), ("teen sau", 1, 300), ("pandrah sau for both", 2, 750),
    ("bhai 600 kar do", 1, 600), ("600 mein de do", 1, 600), ("600 me de do yaar", 1, 600), ("chhe sau rupaye", 1, 600),
    # several prices: ask
    ("110 105 100 95 90 85 80 75 70", 1, "ask"), ("ok 640... or 600... fine 520 final", 1, "ask"), ("500-600", 1, "ask"),
    ("between 500 and 600", 1, "ask"), ("500 or 550", 1, "ask"), ("600, not 650", 1, "ask"), ("six hundred or seven hundred", 1, "ask"),
    ("500 to 600", 1, "ask"), ("either 500 or 600", 1, "ask"), ("500/600", 1, "ask"),
    # one bid said twice is one bid
    ("1200 for both, 600 each", 2, 600), ("600 each, 1200 total", 2, 600), ("600 600 600", 1, 600),
    # no price
    ("4 0 0", 1, None), ("I want this", 1, None), ("cheaper pls", 1, None), ("🤝", 1, None), ("one please", 1, None),
    ("do you have it in blue", 1, None), ("20% off?", 1, None), ("can i get 10 percent off", 1, None), ("", 1, None),
    ("give me a discount", 1, None), ("ek", 1, None), ("do", 1, None),
    # product codes, counts and other digits are not prices
    ("S027 for 600", 1, 600), ("2 x S027 for 1200", 2, 600), ("2 shirts for 1200", 2, 600), ("2 for 1100", 2, 550),
    ("two for 1100", 2, 550), ("one for 600", 1, 600), ("1 piece 600", 1, 600), ("600 per piece", 2, 600), ("600 each", 2, 600),
    ("@600", 2, 600), ("600/pc", 2, 600), ("1200 for 2", 2, 600), ("600 by 5pm", 1, 600),
    # round two: how people really type
    ("600 only", 1, 600), ("only 600", 1, 600), ("rs 600 only", 1, 600), ("600 INR", 1, 600), ("600₹", 1, 600), ("600 rupay", 1, 600),
    ("~600", 1, 600), ("600-ish", 1, 600), ("around 600", 1, 600), ("under 600", 1, 600), ("no more than 600", 1, 600),
    ("600 tops", 1, 600), ("600 incl gst", 1, 600), ("600 + shipping", 1, 600), ("600 (six hundred)", 1, 600),
    ("six fifty", 1, 650), ("one fifty", 1, 150), ("nine ninety nine", 1, 999), ("five ninety", 1, 590), ("six hundred fifty", 1, 650),
    ("६००", 1, 600), ("６００", 1, 600), ("6,00", 1, 600), ("₹६००", 1, 600), ("6️⃣0️⃣0️⃣", 1, None), ("6oo", 1, None),
    ("list is 699, I offer 600", 1, "ask"), ("I paid 800 last time, now 600", 1, "ask"), ("not 700, 600", 1, "ask"),
    ("1200 ke do", 1, 600), ("dono 1200 mein", 1, 600), ("ek 600 mein", 1, 600), ("ek ka 600", 1, 600),
    ("chhe sau ka", 1, 600), ("chhe sau final hai bhai", 1, 600), ("aath sau", 1, 800), ("nau sau ninety nine", 1, 999),
    ("SIX HUNDRED!!!", 1, 600), ("sixhundred", 1, None), ("600rs", 1, 600), ("rs600", 1, 600), ("600/- only", 1, 600),
    ("₹600.", 1, 600), ("600,", 1, 600), ("(600)", 1, 600),
    # round three: sums, halves, grands, spoken ranges, other scripts
    ("40+30", 1, 70), ("400+200", 1, 600), ("400 + 200", 1, 600), ("300+200+100", 1, 600), ("half of 1200", 1, 600),
    ("aadha 1200", 1, 600), ("a grand for both", 2, 500), ("1 grand", 1, 1000), ("five to six hundred", 1, "ask"),
    ("5 to 6 hundred", 1, "ask"), ("paanch se chhe sau", 1, "ask"), ("five or six hundred", 1, "ask"), ("৬০০", 1, 600),
    ("௬௦௦", 1, 600), ("౬౦౦", 1, 600), ("600 = final", 1, 600),
    # lowballs are still bids
    ("50", 1, 50), ("₹1", 1, None), ("100", 1, 100),
]


def main():
    cat = api.catalog()
    bad = 0
    for text, qty, want in CASES:
        r = reader.read_bid(text, cat, {"S027": qty})
        got = r["items"][0]["unit_price"] if r["items"] else ("ask" if r.get("prices") else None)
        if got != want:
            bad += 1
            print(f"FAIL {text!r:44} qty {qty}: wanted {want}, got {got}  ({r['note'] or r['items']})")
    print(f"{len(CASES) - bad}/{len(CASES)} passed")
    return bad


if __name__ == "__main__":
    sys.exit(1 if main() else 0)
