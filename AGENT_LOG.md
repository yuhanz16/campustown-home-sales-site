# Agent log

Add a dated entry each time you work with your AI coding agent, with the newest entry at the bottom. Each entry records what you asked the agent, what it produced, and what you checked or changed. Paste your key prompts in exactly as you typed them. Include at least one time the agent got something wrong, and how you caught it.

Copy this outline for each entry:

```markdown
## YYYY-MM-DD: What you worked on

- **Asked:** "Paste your prompt here."
- **Agent produced:** What it made or changed.
- **Checked or changed:** How you checked it, and what you fixed.
```

## 2026-11-06: Replace the placeholder page with city median sale prices (Claude Code)

- **Asked:** "Read AGENTS.md and docs/data_description_sheet.md first. Then replace the placeholder index.html with a page that shows the median sale price for each city, computed from data/college_town_home_sales.csv. Leave out sales under $10,000 and state that rule on the page."
- **Agent produced:** A script, `scripts/make_city_median_prices.py`, that drops the 40 sales under $10,000 (keeping 35,402) and writes `data/city_median_sale_prices.csv`. A new `index.html` that loads that file and shows a table of all 18 cities, sorted by median, with sales counts and the $10,000 rule stated. A README section on how to rerun the script. It pushed to the branch `claude/pensive-turing-9cc961` but did not open a pull request.
- **Checked or changed:** The agent cross-checked its medians against a separate pandas calculation and loaded the page in a headless browser. I noticed Ann Arbor's median ($572,000) differs from the description sheet ($571,000); the agent explained the sheet uses a $1,000 cutoff instead of $10,000. I opened PR #1 and merged it into main so the site would publish.

## 2026-11-06: Same task given to GitHub Copilot

- **Asked:** "Read AGENTS.md and docs/data_description_sheet.md first. Then replace the placeholder index.html with a page that shows the median sale price for each city, computed from data/college_town_home_sales.csv. Leave out sales under $10,000 and state that rule on the page."
- **Agent produced:** No changes. Copilot found that the page and script from the Claude Code session already did this, and re-checked all 18 cities and the 35,402 qualifying sales against the source CSV.
- **Checked or changed:** I confirmed it didn't overwrite or duplicate the existing work. This showed me that a second agent can re-check the first agent's numbers.

## 2026-11-06: Add a bar chart of city medians (GitHub Copilot)

- **Asked:** I sent only a screenshot (image.png), with no text. Then: "Create pull request"
- **Agent produced:** A horizontal bar chart above the existing table in `index.html`. It uses the same `city_median_sale_prices.csv`, orders cities from highest to lowest median, and adds no chart library. The table and the $10,000 rule are unchanged. For the PR, it noticed the change was sitting on `main`, moved it to a feature branch, committed, pushed, and opened PR #2, "Add city median price bar chart".
- **Checked or changed:** Copilot told me to "open the site in a browser" to check the chart, but the live site publishes only from `main`, so the chart couldn't appear there until the PR was merged. This was the agent's mistake: its check instruction didn't work yet. I merged PR #2, then checked on the live site that the new bar chart sits above the original table. I also compared my site with the instructor's example screenshot on Canvas to confirm the content matches.

# Part 2

From here on, my default way of working was: I sent the prompt to the GitHub Copilot cloud agent (Copilot Auto), Copilot opened a pull request, and before merging I had Claude check it. Claude compared the numbers against a separate pandas calculation and opened the page in a real browser at phone and desktop width. For most rounds I asked Claude to draft the prompt from what I wanted and what the last check found, and then sent it myself; each entry says so. The full prompts are quoted below and also appear in the Copilot sessions. When my Copilot quota ran out, I switched to Claude Code for the last rounds. The full Claude Code conversation for those rounds is in [`docs/claude-code-session.md`](docs/claude-code-session.md).

## 2026-12-01: Q1–Q6 with charts (GitHub Copilot, PR #3)

- **Asked** (I asked Claude to draft this prompt, then sent it):

  > Read AGENTS.md and docs/data_description_sheet.md first.
  >
  > This is Part 2 of the project. The site will become a full analysis site that answers ten questions (Q1 to Q10), has filters, a map, and light/dark modes. This round covers only the foundation and Q1 to Q6. Before writing code, describe your plan and wait for my approval.
  >
  > Rules for every number (these replace the Part 1 rule):
  > - Valid price: sale_price from $10,000 to $5,000,000, inclusive. Use only valid prices unless a question says otherwise.
  > - City means city and state together, e.g. "Champaign, IL" (18 values). Campus area means the university column (11 values).
  > - Days on market = contract_date minus list_date, in days, only on rows with both dates. A blank date is not zero.
  > - Year comes from sale_date. Use the median unless a question asks for the mean.
  > - Never remove rows because two sales share an address; listing_id is the key.
  > - When two or more cities or campus areas tie, report all of them.
  >
  > Architecture: later rounds need filters and questions that recompute in the browser, so load the sale rows in the browser and compute every answer in JavaScript from the data. If the full CSV is slow to load, a script in scripts/ may write a smaller copy with only the columns the site needs, under a new file name. Put shared helpers (median, valid-price filter, number formatting) in one place so later rounds reuse them. Pick one chart library loaded with a script tag that supports tooltips and a dark theme. Show a loading message while the data loads.
  >
  > Build Q1 to Q6, each in its own section labeled Q1 to Q6, with a written answer that states the exact numbers and a chart that shows it, with key values labeled or in tooltips. Q1 to Q6 always use the full dataset; future filters must not change them. Use at least three different chart types across these six.
  > - Q1. Which city has the highest median sale price? Show every city's median. Bar chart, answer city in an accent color.
  > - Q2. Using ALL rows (no price rule), which city's mean sale price is furthest above its median, as a percent of the median: (mean minus median) / median? Show every city's mean and median (for example a dumbbell chart), and explain in one or two sentences what causes the largest gap, naming the specific sale(s) behind it.
  > - Q3. Rank the cities by mean sale price twice: all rows, and valid prices only. Rank 1 is the highest mean. Which cities change rank, and by how many positions? Slope chart.
  > - Q4. For each campus area, the percent change in median sale price from 2024 to 2025 (valid prices). Which had the largest increase, and which decreased? Diverging bar chart.
  > - Q5. For each campus area, the median days on market (valid prices, both dates). Which is slowest and which is fastest? Report all ties.
  > - Q6. For each campus area, total tax_annual_amount divided by total sale_price, using rows with a valid price and a tax_annual_amount greater than 0 and less than 10% of the sale price. Which is highest and lowest?
  >
  > Replace the Part 1 page content. Format prices as whole dollars ($410,000) and percents with one decimal (7.6%). Open a pull request when done, and tell me how to check it.

  Copilot replied with a plan, and I approved it with this reply (also drafted with Claude's help):

  > Approved, go ahead, with these specifics:
  > - Tell me which chart library you chose and why in the PR description.
  > - Use these chart types: Q1 bar, Q2 dumbbell (mean vs median), Q3 slope chart, Q4 diverging bar, Q5 bar or box plot, Q6 bar. Highlight the answer city or campus area in an accent color in each chart.
  > - If you make a smaller data file, generate it with a script in scripts/ and give it a new name. Do not edit the five data/college_town_home_sales.* files.
  > - In the PR description, list the exact answer you got for each of Q1 to Q6 (the numbers and the winning city or campus area), so I can check them.

- **Agent produced:** Q1–Q6 sections in `index.html`, all computed in the browser from the full CSV with Plotly charts (bar, dumbbell, slope, diverging bar) and a light/dark toggle. Its PR listed exact answers, for example Davis, CA at $889,000 for Q1 and a four-way tie at 7 days for Q5.
- **Checked or changed:** Every answer matched the separate pandas calculation. But Copilot said it "checked" the page while its sandbox couldn't load Plotly, so it tested with a stand-in library. In a real browser the charts were squeezed into a thin strip on a phone (a fixed 300-pixel left margin), Q3 had no labels, the Q2 sentence was hard-coded instead of computed, and Q6 showed one decimal so two areas looked tied.

## 2026-12-01: Fix the phone layout and chart labels (GitHub Copilot, PRs #4 and #5)

- **Asked** (I asked Claude to draft this prompt, then sent it), for PR #4:

  > Round 2: fix four problems I found when checking PR #3.
  > 1. On a phone (375px wide) the Q2, Q4, Q5 and Q6 charts are crushed because the left margin is fixed at 300px. Make chart margins and label widths adapt to screen width (for example, shorter campus-area labels or labels above the bars on small screens), so every chart is readable at 375px with no sideways scrolling.
  > 2. Q3 slope chart: label each city's name at both ends of its line (at least the cities that change rank, in the accent color), and remove the empty 0 and 19 rank ticks.
  > 3. Q2: the explanation hard-codes the four large Athens sales. Compute them from the data instead: list the winning city's sales above $5,000,000, with price, address and date.
  > 4. Q6: show the ratios with two decimals (1.93%) so close values don't look tied.
  > Open a pull request and tell me how to check it.

  Then, after checking PR #4 on a phone, in the same session:

  > Checked PR #4 on a 375px phone. Three things to fix in this same PR before I merge:
  > 1. Q3: the labels of cities that don't change rank sit on top of their lines and look crossed out. Put each label outside its line end (left of the left points, right of the right points), or label only the three cities that move and leave the rest to hover.
  > 2. Q4: the negative-bar labels overlap the campus names (for example "-4.6%" runs into "UNC Chapel Hill"). Put the value labels for negative bars inside the bar or on the right side of the zero line so they never touch the axis labels.
  > 3. Hide the Plotly mode bar (displayModeBar: false) on all charts; on a phone it covers the Q2 legend and the top label of Q3.
  > Push to the same branch and tell me when it's ready.

- **Agent produced:** Responsive margins and short city and campus labels on phones, computed Q2 text, two decimals in Q6, and labels on Q3. PR #5 polished the Q3 and Q4 labels further.
- **Checked or changed:** The first fix created new problems that I only saw in the real browser: Q3 labels were struck through by the lines, Q4's negative labels overlapped the campus names, and Plotly's toolbar covered the charts. I sent those back and merged PR #5 after they were fixed.

## 2026-12-01: Q7–Q10 with visitor controls (GitHub Copilot, PR #6)

- **Asked** (I asked Claude to draft this prompt, then sent it):

  > Read AGENTS.md first. Round 3: add Q7 to Q10, the four questions whose answers follow settings the visitor chooses. Keep Q1 to Q6 unchanged.
  >
  > Each question gets its own section (labeled Q7 to Q10) with its own controls, a written answer that states the exact numbers, and a chart. When any control changes, both the chart and the written answer must recompute from the data in the browser. Never show fixed numbers. Ranges include their end values. When cities tie, report all of them and highlight all of them in the accent color. If a setting matches no sales, show a friendly message instead of an empty chart.
  >
  > - Q7. Control: number of bedrooms (exactly that number; offer every bedroom value that appears in the data). Valid prices only ($10,000 to $5,000,000 inclusive). Which city has the lowest median sale price? Show every city's median sale price and number of sales for that bedroom count (bar chart; skip cities with no sales and say so).
  > - Q8. Controls: minimum and maximum price as number inputs, so a visitor can type any amount. The valid-price scope still applies: a sale above $5,000,000 or below $10,000 is never counted, even if the visitor types a wider range. Which city has the shortest median days on market (contract_date minus list_date, rows with both dates only)? Show every city's median days on market and the number of sales used (dot or bar chart).
  > - Q9. Controls: city and year. Use ALL rows that have a sale_date (no price rule). How many sales were recorded in each month, January to December, including months with zero? Identify the busiest month (all of them if tied). Column chart with the busiest month in the accent color.
  > - Q10. Controls: campus area, maximum budget (number input, any amount), and minimum number of bedrooms. Valid prices only, and the sale price must be at most the budget. What is the median miles_to_campus, and how many sales meet the conditions? Show a histogram of miles_to_campus for the matching sales with the median marked.
  >
  > Default settings: Q7 3 bedrooms; Q8 $200,000 to $400,000; Q9 Champaign, IL and 2025; Q10 University of Illinois Urbana-Champaign, $400,000, 3 bedrooms.
  > Style the controls to match the site, keep every chart readable at 375px wide, and keep the mode bar hidden. In the PR description, list the answers you get at the default settings. Open a pull request and tell me how to check it.

- **Agent produced:** Q7–Q10, each with its own controls (bedrooms, price range, city and year, campus, budget, and minimum bedrooms), recomputing in the browser.
- **Checked or changed:** Claude tested the default settings and several random ones against the separate calculation, for example 13 bedrooms (Madison, WI, 1 sale, $822,500), a $0–$10,000 range (the empty-state message), and Davis in 2026 (January and March tied at 16 sales). All matched, including ties.

## 2026-12-01: Explore filters, map, and shareable links (GitHub Copilot, PR #7)

- **Asked** (I asked Claude to draft this prompt, then sent it):

  > Read AGENTS.md first. Round 4: add a site-wide Explore section with filters, key numbers and a map. Q1 to Q6 must never change when filters change. Q7 to Q10 keep their own controls.
  >
  > First, a small fix: in Q7 and Q8, show each city's number of sales directly on the chart (for example in the bar label, "$215,000 · 1,106 sales"), not only in the tooltip. Use "1 sale" for a single sale.
  >
  > Explore section, near the top of the page, after Q1 to Q6 are introduced:
  > 1. Filters: campus area, city (its list narrows to the chosen campus area), year of sale (from sale_date), bedrooms (Any or an exact number), and minimum and maximum price as number inputs. The valid-price scope ($10,000 to $5,000,000 inclusive) always applies. Show a line such as "1,909 of 35,371 sales match, 2 filters on", a Reset filters button, and a friendly message when nothing matches.
  > 2. Key numbers that update whenever any filter changes: number of sales, median sale price, median days on market (contract_date minus list_date, rows with both dates only), and median price per square foot (rows with living_area_sqft greater than 0 only). Under each, say which rows it uses (for example "from 1,248 sales with both dates").
  > 3. Map filter: an interactive Leaflet map with one marker per city, placed at the median latitude and longitude of that city's sales. Clicking a marker selects that city in the filters and updates everything; clicking it again or Reset clears it. Use a light tile layer in light mode and a dark one in dark mode, with proper attribution, and keep it usable at 375px.
  > 4. Range filter with a draggable two-handle slider AND minimum/maximum number inputs for distance from campus (miles_to_campus), and another for year built. The slider and the inputs stay in sync both ways. When a range is at its full extent it does not filter.
  > 5. Home feature filters for basement and fireplace, each with Any, Yes, No and Unknown. A blank value is Unknown, never No. (has_garage has no blanks, so add it only if Unknown still works.)
  > 6. Shareable filters: every filter setting, including the map selection and both ranges, is written to the page address as it changes. Opening a copied link restores the same view. Add a "Copy link to this view" button.
  >
  > Style every control to match the site, keep focus outlines visible, and keep everything readable at 375px with no sideways scrolling. In the PR description, list the key numbers you get with no filters, and with: campus area University of Illinois Urbana-Champaign, year 2025, 3 bedrooms. Open a pull request and tell me how to check it.

- **Agent produced:** The Explore section with nine filters, key numbers, a Leaflet map with one marker per city, and filter settings saved in the page address.
- **Checked or changed:** The numbers were right (35,371 sales and a $410,000 median with no filters). But in dark mode the map showed "API KEY REQUIRED": the CARTO dark tiles it picked need a key, and the agent never saw it. Nearby cities (Champaign, Urbana, Savoy) also sat on top of each other and were hard to tap on a phone. I sent both problems back in the same session (I asked Claude to draft this prompt, then sent it):

  > Checked PR #7 in a real browser. Two map fixes in this same PR before I merge:
  > 1. Dark mode is broken: the CARTO dark_all tiles now show "API KEY REQUIRED" watermarks. Use a tile source that needs no API key in both modes. For example, keep OpenStreetMap tiles (https://tile.openstreetmap.org/{z}/{x}/{y}.png, without the {s} subdomain) and in dark mode darken them with a CSS filter on the tile pane only, so the markers keep their colors. Keep the attribution.
  > 2. Nearby cities overlap (Champaign/Urbana/Savoy, Lafayette/West Lafayette, Chapel Hill/Carrboro/Pittsboro, Gainesville/Newberry, Madison/Middleton) and are hard to tap on a phone. Show each city's name in a tooltip on hover or tap, and when a campus area is selected in the filters, zoom the map to that area's cities so they separate. Make markers large enough to tap at 375px.
  > Push to the same branch and tell me when it's ready.

  Copilot switched to OpenStreetMap tiles with a CSS filter for dark mode, added name tooltips, zoomed the map to the selected campus area, and made the markers bigger. Claude re-checked dark mode and tapping Savoy at 375px before I merged.

## 2026-12-01: Comparison, sortable table, and Data and methods (GitHub Copilot, PR #8)

- **Asked** (I asked Claude to draft this prompt, then sent it): "Read AGENTS.md first. Next round: add three things. 1. Compare two places: let me pick two cities or two campus areas and see them side by side: number of sales, median sale price, median days on market (rows with both dates), and median price per square foot (living area > 0). Valid prices only. Highlight which one is higher for each number. 2. Sortable results table: one row per city, with campus area, number of sales, median sale price, median days on market, and median price per square foot. It follows the Explore filters. Clicking a column header sorts it; clicking again reverses. Use real sort icons (not text arrows) that show which column is sorted and in which direction. On a 375px phone the page must not scroll sideways (the table can scroll inside its own box, or drop columns). 3. Data and methods section near the end: […] Open a pull request and tell me how to check it."
- **Agent produced:** A two-place comparison, an 18-row sortable table with SVG sort icons, and a Data and methods section with the citation.
- **Checked or changed:** All 18 table rows matched pandas, and sorting worked. Two display bugs: a CSS rule made the small gray notes in the comparison cards as large and bold as the numbers, and the table's number columns were pushed off screen (on a phone you saw only City and Campus). My follow-up: "Two display fixes on this PR, please: 1. In the Compare two places cards, the scope lines … show at the same large bold size as the numbers. … 2. In the Sales by city table, the number columns are hidden off to the right … Don't change any numbers." Both were fixed before I merged.

## 2026-12-01: Insights P1, blank dates are not zero days (GitHub Copilot, PRs #9 and #10)

- **Asked** (drafted with Claude's help): "Read AGENTS.md first. Next round: add an Insights section before Data and methods, with two parts. P1 — Data quality: blank dates are not zero days. […] Show this as a before/after chart (correct vs. wrong for each city, sorted by the size of the gap), plus one short paragraph that states the overall numbers and the city with the biggest gap. Don't hard-code any numbers. P2 — Working with an agent: add a heading and an empty placeholder paragraph that says "Written by the site author." Do not write this text yourself; I will write it."
- **Agent produced:** A before/after chart for 18 cities and a summary: 20.8% of valid-price sales are missing a date, and treating blanks as 0 drops the median from 11 to 6 days (Pittsboro, NC goes from 38 to 4).
- **Checked or changed:** The numbers matched pandas, but the legend showed "Correct" in orange while 17 of 18 correct markers were green. Its fix then broke the chart into 36 rows (the lines kept the old labels), which it reported as checked. My next fix sent the agent into a loop: it waited more than 40 minutes on a local server that never exits, until I stopped it with "You're stuck waiting on a local server that never exits. Stop it, skip the browser check, and just commit and push the chart fix to this PR." Meanwhile PR #9 had been merged with the broken chart, so the fix went in through a new PR #10. Lesson: wait for the check to finish before merging. For P2, Claude drafted a version from the points I chose, I revised it, and I added it directly on `main`.

## 2026-12-01: Design round 1, warm vintage palette and fonts (GitHub Copilot, PR #11)

- **Asked** (drafted with Claude's help, from my own references: warm, vintage, magazine-like): "Read AGENTS.md first. Design round 1: typography and color. I want a warm, vintage editorial look, like a lifestyle magazine. Change only styling, not any numbers or features. 1. Fonts (Google Fonts): Playfair Display for headings …, Source Serif 4 for body text. … 2. Light palette: background #F6EFE3, … main accent burgundy #7A1F2B, second accent terracotta #B5552E, support olive #6B7A4B … 3. Dark mode: warm espresso, not black. … 4. Charts: use the same palette in every Plotly chart …"
- **Agent produced:** The new fonts and palette across the page and charts, with contrast ratios listed in the PR.
- **Checked or changed:** In Q4 the largest increase and the decreases were the same terracotta, and in dark mode the highlight color was too close to the regular bars. I sent both back ("Use olive for decreases … Make dark-mode highlights clearly different …") and merged after the fix.

## 2026-12-01: Design round 2, and the Copilot quota runs out (Claude Code, PR #12)

- **Asked:** I sent Copilot a layout prompt (magazine masthead, contents bar, editorial sections, styled controls, collapsible phone filters). It finished the work, but when I asked it to push, it answered "You have exceeded your monthly quota," and the "Create pull request" button failed too. So I asked Claude Code: "也不行，我们用Claude code做？" (That didn't work either. Should we use Claude Code?)
- **Agent produced:** Claude Code rebuilt the same round 2 plan locally: masthead with double rules, a sticky contents bar, editorial section layout, palette-matched dropdowns and buttons, and a filter panel that starts closed on phones. I installed the GitHub CLI and signed in so it could push and open PR #12.
- **Checked or changed:** It checked phone and desktop widths in light and dark mode and confirmed the numbers and shared links were unchanged. It also caught and fixed its own bug (price inputs stretched too tall). I looked at the result and merged.

## 2026-12-01: Design round 3, finishing touches (Claude Code, PR #13)

- **Asked:** "Merged, round 3"
- **Agent produced:** Fixes for the small issues we had collected: Q3 labels colliding with the rank numbers, "1 sales" wording, dollar amounts shown under price inputs, Davis's campus name on phones (its name contains a comma, which broke the short label), the campus sort order, a blank gap in the comparison cards, a favicon, and a footer.
- **Checked or changed:** Numbers re-checked against the separate calculation (for example Q9: Champaign 2025, 717 sales, June busiest with 86).

## 2026-12-01: Design round 4, my own design notes (Claude Code, PR #14)

- **Asked:** After looking at the live site myself: "这些字体有点小，然后有点遮挡了；barchart感觉颜色有点太相近了，然后或许也可以淡一点然后现在的序号感觉有点confused？为什么要带个2在前面；这个bar跟学校名字的字体稍微有点间距吧，现在挨得太近了；然后右边显示的数据也是，稍微保留一点点距离，感觉正文的字体（insights部分的）可以稍微再大一点；跟我确认完了怎么改之后再开始改" (Roughly: the fonts are small and overlap; the bar colors are too similar and could be lighter; the numbering is confusing, why is there a 2 in front; add space between the bars and the school names, and between the bars and the numbers on the right; the Insights body text could be bigger; confirm the plan with me before changing anything.)
- **Agent produced:** First a plan for each point, which I approved. Then: lighter regular bars so the highlighted answer stands out, spacing around bar labels, larger Q3 labels, "QUESTION 1" labels (the italic Q in Playfair Display looked like a 2), and larger body text.
- **Checked or changed:** I approved the plan before any change was made, then merged after it checked both widths and both modes.

## 2026-12-01: README for visitors (Claude Code, PR #15)

- **Asked:** "Merged, do README"
- **Agent produced:** A README written for people visiting the site: the live link, the ten questions, a few findings, how to use Explore and shared links, the calculation rules, how the site was built, how to run it locally, and what each file is.
- **Checked or changed:** I read it before merging. The findings it quotes were checked against the separate calculation.

## 2026-12-07: Range filters side by side, and Insights checked against the rubric (Claude Code, PR #18)

- **Asked:** "这一页两个slicer能不能并排？现在看着怪怪的；然后这个copylink 什么意思。别的你最后再根据评分标准逐个检查一下" (Can the two sliders sit side by side? What does Copy link mean? Then check everything against the grading criteria.) Then: "Prefer the agent" and "p1也详细一点" (make P1 more detailed too).
- **Agent produced:** The two range filters in their own side-by-side row with From/To labels, a line explaining the copied link, and an updated P1 chart note. The rubric check found that P2 did not compare the agent with a Jupyter notebook or say which I prefer, and that P1 was short. Claude drafted a Jupyter paragraph from my answer and two P1 paragraphs (the problem, and how the site handles it).
- **Checked or changed:** Checked at 1400px and 375px with no console errors; the P1 ranking numbers (15 of 18 cities change rank; Iowa City 23.5 → 3 days; Pittsboro 38 → 4 days) were recomputed in pandas. I read and approved the new P1 and P2 text.
