# College-town Home Sales

## What this site is for

This site analyzes home sales across 18 cities and 11 campus areas. It answers ten questions about city prices, yearly changes, days on market, annual property tax relative to sale price, and visitor-selected housing filters. It is written for students, families, and university staff comparing housing markets near campus.

## Live site

https://yuhanz16.github.io/campustown-home-sales-site/

## Data notes and calculation rules

- **Source:** College-town home sales dataset v1.0, 35,442 sales dated March 2023 to March 2026.
- **Price rule:** Valid `sale_price` is $10,000 to $5,000,000 inclusive. Q2 explicitly uses all rows without a price rule.
- **Grouping:** A city is `city` and `state` together; a campus area is the `university` field.
- **Sale identity:** Rows are counted by `listing_id`; repeated addresses are not deduplicated.
- **Dates:** Sale year comes from `sale_date`. Days on market is `contract_date` minus `list_date`, only when both dates are present.
- **Other caveats:** `home_type` is unreliable. `tax_assessed_value` is not the sale price. Missing listing dates are not random. See the [data description sheet](docs/data_description_sheet.md).

## Questions and calculations

Q1 compares each city's median valid-price sale. Q2 compares each city's mean and median using all rows, and names the high-price sales behind the largest gap. Q3 ranks city means using all rows and valid prices only. Q4 compares the valid-price median for 2024 and 2025 by campus area. Q5 reports the median days on market for valid-price rows with both dates. Q6 divides total annual tax by total sale price for valid-price rows whose tax is greater than zero and less than 10% of sale price.

Q7 compares city medians and counts for the selected exact bedroom count, using valid prices. Q8 compares city median days on market for sales inside the visitor's inclusive price range, still limited to valid prices and rows with both dates. Q9 counts sales by month for the selected city and year, including all prices and only rows with a sale date. Q10 shows the median campus distance and histogram for the selected campus, maximum budget, and minimum bedroom count, using valid prices.

The Explore section filters the valid-price sales by campus area, city, sale year, exact bedroom count, price, campus distance, year built, basement, and fireplace. It reports the matching count, median sale price, median days on market, and median price per square foot, plus a Leaflet map with one median-coordinate marker per matching city. Its settings, including the selected city, are shareable through the page URL. These filters do not affect Q1–Q6 or the independent controls for Q7–Q10. Blank basement and fireplace values are treated as unknown, not no; full distance and year-built ranges do not filter.

Explore also compares two selected cities or campus areas using the active filters and shows a sortable, per-city results table from the same matching valid-price sales. Both include the median days on market only for rows with both dates and median price per square foot only for rows with positive living area.

All answers and charts run in the browser from the source CSV and recompute when settings change; no precomputed analysis file is used.

## Tools we used

- Plain HTML, CSS, and JavaScript
- Plotly.js, loaded from its CDN, for interactive charts with tooltips and theme-aware styling
- Leaflet, loaded from its CDN, for the interactive Explore map using attributed OpenStreetMap tiles; dark mode styles only the tile pane, leaving markers unchanged
- GitHub Pages and GitHub Actions for publishing

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
