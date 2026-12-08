# What do home sales tell us?

**A data story about housing near 11 U.S. college campuses.**

👉 **Visit the site: https://yuhanz16.github.io/campustown-home-sales-site/**

This site looks at 35,442 home sales in 18 college towns, from Davis, CA to Charlottesville, VA. It is for students, families, and university staff who want to compare housing markets near campus. Every number is calculated in your browser from the raw sales data, so you can change the settings and watch the answers update.

## What you can find out

**Ten questions, each with a written answer and a chart:**

| | Question |
|---|---|
| Q1 | Which city has the highest median sale price? |
| Q2 | Where does the average sit furthest above the median, and which sales cause it? |
| Q3 | How do city rankings move once impossible prices are removed? |
| Q4 | How did median prices change from 2024 to 2025 in each campus area? |
| Q5 | Where do homes sit on the market longest and shortest? |
| Q6 | Which campus areas have the highest and lowest property tax relative to price? |
| Q7 | Which city is cheapest for the number of bedrooms you choose? |
| Q8 | Which city sells fastest in the price range you choose? |
| Q9 | Which month was busiest for a city and year you choose? |
| Q10 | How far from campus are homes that fit your budget and bedroom minimum? |

**A few things the data shows:**

- Davis, CA has the highest median sale price ($889,000); Urbana, IL has the lowest ($229,900).
- One $81.5 million sale in Athens, GA pulls its average far above its median, which is why the site uses medians by default.
- About 1 in 5 sales is missing a listing or contract date. Counting those blanks as "0 days" would cut the typical time on market from 11 days to 6. The Insights section shows this city by city.

## How to use the site

- **Explore:** filter sales by campus area, city, year, bedrooms, price, distance from campus, year built, basement, and fireplace. The key numbers, map, two-place comparison, and sortable table all follow your filters.
- **Share a view:** your Explore filters are saved in the page address. Use **Copy link to this view** to send someone exactly what you see.
- **Compare two places:** pick two cities or two campus areas and see them side by side.
- **Map:** tap a city's marker to filter to it; tap it again to clear.
- **Questions 7–10** have their own controls, separate from Explore.
- **Light or dark mode:** use the button in the top corner. The site also works on a phone, where the filters fold into a panel so the results come first.

## How the numbers are calculated

- **Valid prices:** a sale counts when its price is $10,000 to $5,000,000, inclusive. Q2 and Q9 use all rows, and Q3 compares both.
- **Places:** a city includes its state ("Champaign, IL"). A campus area is the university the sale is assigned to.
- **Each row is one sale,** identified by `listing_id`. Sales that share an address are kept, because the same home can sell more than once.
- **Days on market** is the contract date minus the list date, only for sales that have both dates.
- **Missing values** are never treated as zero or "no". Blank basement or fireplace values show as Unknown, and a living area of 0 is left out of price per square foot.
- **Ties** are always reported in full; Q5, for example, has a four-way tie.

The full rules are in the site's **Data and methods** section, and the dataset's known problems are listed in the [data description sheet](docs/data_description_sheet.md).

## How this site was built

The site was built by directing AI coding agents and checking their work:

- **Part 1:** Claude Code (on the web) and GitHub Copilot built the first city-price page.
- **Part 2:** the GitHub Copilot cloud agent (Copilot Auto) built the ten questions, Explore, the map, comparison, table, Insights, and the first design round. When the monthly Copilot quota ran out, the later design rounds were built locally with Claude Code.
- **Checking:** every pull request was checked against an independent pandas calculation and viewed in a real browser at phone and desktop widths before merging. `AGENT_LOG.md` records the prompts and what went wrong along the way.

**Technology:** plain HTML, CSS, and JavaScript; [Plotly.js](https://plotly.com/javascript/) for charts; [Leaflet](https://leafletjs.com/) with OpenStreetMap tiles for the map; Google Fonts (Playfair Display and Source Serif 4); hosted on GitHub Pages.

## Run it yourself

The site needs a small local web server, because the page loads the CSV file:

```bash
git clone https://github.com/yuhanz16/campustown-home-sales-site.git
cd campustown-home-sales-site
python3 -m http.server 8000
```

Then open http://localhost:8000. An internet connection is needed for the chart, map, and font libraries.

## What's in this repository

| Path | What it is |
|---|---|
| `index.html` | The page: layout, styles, and text |
| `scripts/analysis.js` | All calculations, charts, filters, and the map |
| `data/college_town_home_sales.csv` | The source data the site reads (also provided as `.xlsx`, `.parquet`, `.sqlite`, and `.duckdb`) |
| `docs/data_description_sheet.md` | Column definitions and known data problems |
| `AGENTS.md` | Instructions given to the coding agents |
| `AGENT_LOG.md` | A log of prompts, results, and fixes |
| `docs/claude-code-session.md` | The Claude Code conversation for the later rounds (PRs #12–#18) |
| `scripts/make_city_median_prices.py`, `data/city_median_sale_prices.csv` | Left over from Part 1; the current site does not use them |

## Data citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.

Source values are as reported by the collection source and have not been checked against county records.
