(function () {
  "use strict";

  var MIN_VALID_PRICE = 10_000;
  var MAX_VALID_PRICE = 5_000_000;
  var colors = {
    light: { text: "#2B211C", muted: "#6E6259", grid: "#E5D8C7", surface: "#FBF7F0", bar: "#D2AFA8", mark: "#7A1F2B" },
    dark: { text: "#F1E7D8", muted: "#C2B3A4", grid: "#493A32", surface: "#2A211C", bar: "#8C6A64", mark: "#D7838C" }
  };
  var accent = { light: "#B5552E", dark: "#E3B45C" };
  var positive = { light: "#6B7A4B", dark: "#A6B981" };
  var negative = { light: "#6B7A4B", dark: "#A6B981" };
  var money = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 0
  });
  var number = new Intl.NumberFormat("en-US");
  var oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  var twoDecimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  var status = document.getElementById("status");
  var exploreMap = null;
  var exploreMarkers = null;
  var exploreExtents = {};
  var exploreTileLayer = null;
  var exploreRows = [];
  var exploreValidPriceCount = 0;
  var exploreVisibleRows = [];
  var exploreSelectedCity = "";
  var exploreMatches = [];
  var exploreSort = { key: "city", direction: "asc" };
  var campusShortNames = {
    "Purdue University": "Purdue",
    "The Pennsylvania State University": "Penn State",
    "The University of Iowa": "Iowa",
    "The University of North Carolina at Chapel Hill": "UNC Chapel Hill",
    "University of California, Davis": "UC Davis",
    "University of Florida": "Florida",
    "University of Georgia": "Georgia",
    "University of Illinois Urbana-Champaign": "UIUC",
    "University of Michigan": "Michigan",
    "University of Virginia": "Virginia",
    "University of Wisconsin-Madison": "Wisconsin"
  };

  function parseCsv(text) {
    var records = [];
    var record = [];
    var field = "";
    var quoted = false;
    for (var i = 0; i < text.length; i += 1) {
      var char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else if (char === '"') {
          quoted = false;
        } else {
          field += char;
        }
      } else if (char === '"' && field.length === 0) {
        quoted = true;
      } else if (char === ",") {
        record.push(field);
        field = "";
      } else if (char === "\n") {
        record.push(field.replace(/\r$/, ""));
        records.push(record);
        record = [];
        field = "";
      } else {
        field += char;
      }
    }
    if (quoted) { throw new Error("The CSV contains an unterminated quoted field."); }
    if (field.length || record.length) {
      record.push(field.replace(/\r$/, ""));
      records.push(record);
    }
    if (!records.length) { throw new Error("The CSV is empty."); }
    var headers = records.shift();
    return records.filter(function (cells) {
      return cells.length > 1 || cells[0] !== "";
    }).map(function (cells) {
      var row = {};
      headers.forEach(function (header, index) {
        row[header] = cells[index] === undefined ? "" : cells[index];
      });
      return row;
    });
  }

  function numeric(value) {
    return value === "" || value === null || value === undefined ? NaN : Number(value);
  }

  function median(values) {
    if (!values.length) { return NaN; }
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function mean(values) {
    return values.reduce(function (sum, value) { return sum + value; }, 0) / values.length;
  }

  function isTie(left, right) {
    return Math.abs(left - right) <= Math.max(1, Math.abs(left), Math.abs(right)) * 1e-12;
  }

  function isValidPrice(price) {
    return Number.isFinite(price) && price >= MIN_VALID_PRICE && price <= MAX_VALID_PRICE;
  }

  function cityName(row) {
    return row.city + ", " + row.state;
  }

  function groupRows(rows, keyOf) {
    var groups = new Map();
    rows.forEach(function (row) {
      var key = keyOf(row);
      if (!groups.has(key)) { groups.set(key, []); }
      groups.get(key).push(row);
    });
    return groups;
  }

  function daysBetween(start, end) {
    if (!start || !end) { return NaN; }
    var startTime = Date.parse(start + "T00:00:00Z");
    var endTime = Date.parse(end + "T00:00:00Z");
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) { return NaN; }
    return (endTime - startTime) / 86_400_000;
  }

  function moneyText(value) { return money.format(Math.round(value)); }
  function percentText(value) { return oneDecimal.format(value) + "%"; }
  function percentTextTwoDecimals(value) { return twoDecimals.format(value) + "%"; }
  function isCompactScreen() { return window.innerWidth <= 560; }
  function cityChartLabel(label) {
    return isCompactScreen() ? label.replace(/, [A-Z]{2}$/, "") : label;
  }
  function campusChartLabel(label) {
    return isCompactScreen() ? campusShortNames[label] || label : label;
  }
  function salesText(count) {
    return number.format(count) + (count === 1 ? " sale" : " sales");
  }
  function attachMoneyHint(id) {
    var input = document.getElementById(id);
    if (!input) { return function () {}; }
    var hint = document.createElement("span");
    hint.className = "money-hint";
    hint.setAttribute("aria-hidden", "true");
    input.insertAdjacentElement("afterend", hint);
    function refresh() {
      var value = Number(input.value);
      hint.textContent = input.value !== "" && Number.isFinite(value) ? "= " + moneyText(value) : "";
    }
    input.addEventListener("input", refresh);
    input.addEventListener("change", refresh);
    refresh();
    return refresh;
  }
  function cityCountChartLabel(city) {
    return cityChartLabel(city.label) + " · " + number.format(city.count) +
      (city.count === 1 ? " sale" : " sales");
  }

  function setAnswer(id, text) {
    document.getElementById(id).textContent = text;
  }

  function showNoMatches(chartId, answerId, message) {
    var chart = document.getElementById(chartId);
    if (window.Plotly && typeof window.Plotly.purge === "function") {
      window.Plotly.purge(chart);
    }
    chart.hidden = true;
    setAnswer(answerId, message);
    return Promise.resolve();
  }

  function readNumberInput(id) {
    var value = document.getElementById(id).value.trim();
    return value === "" ? NaN : Number(value);
  }

  function fillSelect(id, values, selectedValue) {
    var select = document.getElementById(id);
    select.textContent = "";
    values.forEach(function (value) {
      var option = document.createElement("option");
      option.value = String(value);
      option.textContent = String(value);
      select.appendChild(option);
    });
    if (values.some(function (value) { return String(value) === String(selectedValue); })) {
      select.value = String(selectedValue);
    } else if (values.length) {
      select.value = String(values[0]);
    }
  }

  function themeColors() {
    return colors[document.documentElement.dataset.theme === "dark" ? "dark" : "light"];
  }

  function layoutBase(height, margin) {
    var theme = themeColors();
    return {
      autosize: true,
      height: height,
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      font: { color: theme.text, family: '"Source Serif 4", Georgia, serif', size: 14 },
      margin: margin || { l: 220, r: 38, t: 24, b: 55 },
      xaxis: { gridcolor: theme.grid, zerolinecolor: theme.grid, automargin: true },
      yaxis: { gridcolor: theme.grid, zerolinecolor: theme.grid, automargin: true },
      hoverlabel: { bgcolor: theme.surface, font: { color: theme.text } }
    };
  }

  function plot(id, traces, layout) {
    document.getElementById(id).hidden = false;
    traces.forEach(function (trace) {
      if (trace.type === "bar" && trace.orientation === "h" && Array.isArray(trace.text)) {
        trace.text = trace.text.map(function (value) { return value ? "\u2002" + value : value; });
      }
    });
    if (layout && layout.yaxis) { layout.yaxis = Object.assign({ ticklabelstandoff: 10 }, layout.yaxis); }
    return window.Plotly.newPlot(id, traces, layout, {
      responsive: true, displayModeBar: false, displaylogo: false,
      modeBarButtonsToRemove: ["lasso2d", "select2d"]
    });
  }

  function computeQuestions(rows) {
    var cityGroups = groupRows(rows, cityName);
    var cities = Array.from(cityGroups, function (entry) {
      var label = entry[0];
      var sales = entry[1];
      var allPrices = sales.map(function (row) { return numeric(row.sale_price); }).filter(Number.isFinite);
      var validPrices = allPrices.filter(isValidPrice);
      return {
        label: label,
        rows: sales,
        allPrices: allPrices,
        validPrices: validPrices,
        allMean: mean(allPrices),
        allMedian: median(allPrices),
        validMean: mean(validPrices),
        validMedian: median(validPrices)
      };
    });

    var q1 = cities.slice().sort(function (a, b) {
      return b.validMedian - a.validMedian || a.label.localeCompare(b.label);
    });
    var q2 = cities.map(function (city) {
      return Object.assign({}, city, { gap: (city.allMean - city.allMedian) / city.allMedian });
    }).sort(function (a, b) { return b.gap - a.gap || a.label.localeCompare(b.label); });
    var q3All = cities.slice().sort(function (a, b) {
      return b.allMean - a.allMean || a.label.localeCompare(b.label);
    });
    var q3Valid = cities.slice().sort(function (a, b) {
      return b.validMean - a.validMean || a.label.localeCompare(b.label);
    });
    q3All.forEach(function (city, index) { city.rankAll = index + 1; });
    q3Valid.forEach(function (city, index) { city.rankValid = index + 1; });
    var q3 = cities.map(function (city) {
      return Object.assign({}, city, { rankChange: city.rankAll - city.rankValid });
    });
    var q4Groups = new Map();
    rows.forEach(function (row) {
      var year = row.sale_date.slice(0, 4);
      var price = numeric(row.sale_price);
      if (!isValidPrice(price) || (year !== "2024" && year !== "2025")) { return; }
      if (!q4Groups.has(row.university)) { q4Groups.set(row.university, { "2024": [], "2025": [] }); }
      q4Groups.get(row.university)[year].push(price);
    });
    var q4 = Array.from(q4Groups, function (entry) {
      var med2024 = median(entry[1]["2024"]);
      var med2025 = median(entry[1]["2025"]);
      return {
        label: entry[0],
        med2024: med2024,
        med2025: med2025,
        change: (med2025 - med2024) / med2024 * 100
      };
    }).sort(function (a, b) { return b.change - a.change || a.label.localeCompare(b.label); });

    var q5Groups = new Map();
    rows.forEach(function (row) {
      var price = numeric(row.sale_price);
      var days = daysBetween(row.list_date, row.contract_date);
      if (!isValidPrice(price) || !Number.isFinite(days)) { return; }
      if (!q5Groups.has(row.university)) { q5Groups.set(row.university, []); }
      q5Groups.get(row.university).push(days);
    });
    var q5 = Array.from(q5Groups, function (entry) {
      return { label: entry[0], days: median(entry[1]), count: entry[1].length };
    }).sort(function (a, b) { return a.days - b.days || a.label.localeCompare(b.label); });

    var q6Groups = new Map();
    rows.forEach(function (row) {
      var price = numeric(row.sale_price);
      var tax = numeric(row.tax_annual_amount);
      if (!isValidPrice(price) || !Number.isFinite(tax) || tax <= 0 || tax >= price * 0.1) { return; }
      if (!q6Groups.has(row.university)) {
        q6Groups.set(row.university, { taxTotal: 0, priceTotal: 0, count: 0 });
      }
      var group = q6Groups.get(row.university);
      group.taxTotal += tax;
      group.priceTotal += price;
      group.count += 1;
    });
    var q6 = Array.from(q6Groups, function (entry) {
      return {
        label: entry[0],
        taxTotal: entry[1].taxTotal,
        priceTotal: entry[1].priceTotal,
        count: entry[1].count,
        ratio: entry[1].taxTotal / entry[1].priceTotal
      };
    }).sort(function (a, b) { return b.ratio - a.ratio || a.label.localeCompare(b.label); });

    return { cities: cities, q1: q1, q2: q2, q3: q3, q4: q4, q5: q5, q6: q6 };
  }

  function renderQ1(data) {
    var champion = data.q1[0];
    var leaders = data.q1.filter(function (city) { return isTie(city.validMedian, champion.validMedian); });
    setAnswer("q1-answer", leaders.map(function (city) { return city.label; }).join(", ") +
      (leaders.length > 1 ? " tie for the highest median sale price at " : " has the highest median sale price at ") +
      moneyText(champion.validMedian) + ". The chart shows all " + number.format(data.q1.length) +
      " cities, using valid prices only.");
    var theme = themeColors();
    var labels = data.q1.map(function (city) { return cityChartLabel(city.label); });
    return plot("q1-chart", [{
      type: "bar",
      orientation: "h",
      y: labels,
      x: data.q1.map(function (city) { return city.validMedian; }),
      marker: { color: data.q1.map(function (city) { return isTie(city.validMedian, champion.validMedian) ? accent[document.documentElement.dataset.theme] : theme.bar; }) },
      text: data.q1.map(function (city) { return moneyText(city.validMedian); }),
      textposition: "outside",
      cliponaxis: false,
      customdata: data.q1.map(function (city) { return [city.label, city.validPrices.length]; }),
      hovertemplate: "%{customdata[0]}<br>Median: %{text}<br>Valid-price sales: %{customdata[1]:,}<extra></extra>"
    }], Object.assign(layoutBase(600, { l: isCompactScreen() ? 105 : 180, r: 90, t: 12, b: 45 }), {
      showlegend: false,
      xaxis: { title: "Median sale price", tickprefix: "$", tickformat: "~s", gridcolor: theme.grid, zerolinecolor: theme.grid, range: [0, champion.validMedian * 1.2] },
      yaxis: { categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true }
    }));
  }

  function renderQ2(data) {
    var winner = data.q2[0];
    var leaders = data.q2.filter(function (city) { return isTie(city.gap, winner.gap); });
    var highSales = winner.rows.filter(function (row) {
      return numeric(row.sale_price) > MAX_VALID_PRICE;
    }).sort(function (a, b) { return numeric(b.sale_price) - numeric(a.sale_price); });
    var saleDetails = highSales.map(function (row) {
      return moneyText(numeric(row.sale_price)) + " at " + row.address_street + " (" +
        (row.sale_date || "date not recorded") + ")";
    }).join("; ");
    setAnswer("q2-answer", leaders.map(function (city) { return city.label; }).join(", ") +
      (leaders.length > 1 ? " tie for the largest mean-over-median gap: mean " : " has the largest mean-over-median gap: mean ") +
      moneyText(winner.allMean) + " versus median " + moneyText(winner.allMedian) +
      " (" + percentText(winner.gap * 100) + "). Sales in " + winner.label +
      " above $5,000,000: " + (saleDetails || "none") + ".");
    var theme = themeColors();
    var labels = data.q2.map(function (city) { return cityChartLabel(city.label); });
    var segments = data.q2.map(function (city) {
      return {
        type: "scatter", mode: "lines", x: [city.allMedian, city.allMean],
        y: [cityChartLabel(city.label), cityChartLabel(city.label)],
        line: { color: isTie(city.gap, winner.gap) ? accent[document.documentElement.dataset.theme] : theme.grid, width: 3 },
        hoverinfo: "skip", showlegend: false
      };
    });
    var markers = [
      {
        type: "scatter", mode: "markers", name: "Median", x: data.q2.map(function (city) { return city.allMedian; }),
        y: labels, marker: { color: theme.mark, size: 10, symbol: "circle" },
        customdata: data.q2.map(function (city) { return [city.label, city.gap * 100]; }),
        hovertemplate: "%{customdata[0]}<br>Median: %{x:$,.0f}<br>Mean above median: %{customdata[1]:.1f}%<extra>Median</extra>"
      },
      {
        type: "scatter", mode: "markers", name: "Mean", x: data.q2.map(function (city) { return city.allMean; }),
        y: labels,         marker: { color: data.q2.map(function (city) { return isTie(city.gap, winner.gap) ? accent[document.documentElement.dataset.theme] : positive[document.documentElement.dataset.theme]; }), size: 10, symbol: "diamond" },
        customdata: data.q2.map(function (city) { return [city.label, city.allMedian, city.gap * 100]; }),
        hovertemplate: "%{customdata[0]}<br>Mean: %{x:$,.0f}<br>Median: %{customdata[1]:$,.0f}<br>Mean above median: %{customdata[2]:.1f}%<extra>Mean</extra>"
      }
    ];
    return plot("q2-chart", segments.concat(markers), Object.assign(layoutBase(650, { l: isCompactScreen() ? 105 : 220, r: 38, t: 12, b: 55 }), {
      showlegend: true,
      legend: { orientation: "h", y: 1.08 },
      xaxis: { title: "Sale price (all rows)", tickprefix: "$", tickformat: "~s", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: { categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true }
    }));
  }

  function renderQ3(data) {
    var changes = data.q3.filter(function (city) { return city.rankChange !== 0; });
    setAnswer("q3-answer", changes.map(function (city) {
      var movement = Math.abs(city.rankChange);
      return city.label + " " + (city.rankChange > 0 ? "improves" : "falls") + " from rank " +
        city.rankAll + " to " + city.rankValid + " (" + movement + (movement === 1 ? " position)." : " positions).");
    }).join(" "));
    var theme = themeColors();
    var traces = data.q3.map(function (city) {
      var cityLabel = city.label.replace(/, [A-Z]{2}$/, "");
      var lineColor = city.rankChange ? accent[document.documentElement.dataset.theme] : theme.bar;
      return {
        type: "scatter", mode: "lines+markers+text", name: city.label,
        x: ["All rows", "Valid prices only"], y: [city.rankAll, city.rankValid],
        line: { color: lineColor, width: city.rankChange ? 3 : 1.5 },
        marker: { color: lineColor, size: city.rankChange ? 9 : 7 },
        text: city.rankChange ? [cityLabel, cityLabel] : ["", ""],
        textposition: ["middle left", "middle right"],
        textfont: { color: city.rankChange ? accent[document.documentElement.dataset.theme] : theme.muted, size: city.rankChange ? 13 : 11 },
        cliponaxis: false,
        customdata: [[city.label, city.allMean, city.rankAll], [city.label, city.validMean, city.rankValid]],
        hovertemplate: "%{customdata[0]}<br>%{x}<br>Rank: %{customdata[2]}<br>Mean sale price: %{customdata[1]:$,.0f}<extra></extra>",
        showlegend: false
      };
    });
    var compact = isCompactScreen();
    return plot("q3-chart", traces, Object.assign(layoutBase(compact ? 690 : 610, { l: 56, r: 24, t: 12, b: 70 }), {
      xaxis: { type: "category", categoryorder: "array", categoryarray: ["All rows", "Valid prices only"], range: compact ? [-0.75, 1.75] : [-0.6, 1.6], gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: {
        title: "Mean-price rank (1 = highest)",
        tickmode: "array",
        tickvals: Array.from({ length: 18 }, function (_, index) { return index + 1; }),
        range: [18.5, 0.5],
        gridcolor: theme.grid,
        zerolinecolor: theme.grid
      }
    }));
  }

  function renderQ4(data) {
    var winner = data.q4[0];
    var leaders = data.q4.filter(function (area) { return isTie(area.change, winner.change); });
    var decreases = data.q4.filter(function (area) { return area.change < 0; });
    setAnswer("q4-answer", leaders.map(function (area) { return area.label; }).join(", ") +
      (leaders.length > 1 ? " tied for the largest increase: " : " had the largest increase: ") + percentText(winner.change) +
      " (median " + moneyText(winner.med2024) + " in 2024 to " + moneyText(winner.med2025) +
      " in 2025). Decreases: " + decreases.map(function (area) {
        return area.label + " (" + percentText(area.change) + ")";
      }).join("; ") + ".");
    var theme = themeColors();
    var labels = data.q4.map(function (area) { return campusChartLabel(area.label); });
    var negativeAreas = data.q4.filter(function (area) { return area.change < 0; });
    var traces = [{
      type: "bar", orientation: "h", y: labels,
      x: data.q4.map(function (area) { return area.change; }),
      marker: { color: data.q4.map(function (area) {
        if (isTie(area.change, winner.change)) { return accent[document.documentElement.dataset.theme]; }
        return area.change < 0 ? negative[document.documentElement.dataset.theme] : theme.bar;
      }) },
      text: data.q4.map(function (area) {
        return area.change > 0 ? "+" + percentText(area.change) : "";
      }),
      textposition: "outside", cliponaxis: false,
      customdata: data.q4.map(function (area) { return [area.label, area.med2024, area.med2025, area.change]; }),
      hovertemplate: "%{customdata[0]}<br>Change: %{customdata[3]:.1f}%<br>2024 median: %{customdata[1]:$,.0f}<br>2025 median: %{customdata[2]:$,.0f}<extra></extra>"
    }];
    if (negativeAreas.length) {
      traces.push({
        type: "scatter", mode: "text",
        x: negativeAreas.map(function () { return 0; }),
        y: negativeAreas.map(function (area) { return campusChartLabel(area.label); }),
        text: negativeAreas.map(function (area) { return percentText(area.change); }),
        textposition: "middle right",
        textfont: { color: negative[document.documentElement.dataset.theme], size: 12 },
        hoverinfo: "skip", showlegend: false, cliponaxis: false
      });
    }
    return plot("q4-chart", traces, Object.assign(layoutBase(570, { l: isCompactScreen() ? 105 : 220, r: 90, t: 12, b: 55 }), {
      showlegend: false,
      xaxis: { title: "Change in median sale price", ticksuffix: "%", zeroline: true, zerolinewidth: 2, zerolinecolor: theme.muted, gridcolor: theme.grid },
      yaxis: { categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true }
    }));
  }

  function renderQ5(data) {
    var fastest = data.q5[0].days;
    var slowest = data.q5[data.q5.length - 1].days;
    var fastAreas = data.q5.filter(function (area) { return area.days === fastest; });
    var slowAreas = data.q5.filter(function (area) { return area.days === slowest; });
    setAnswer("q5-answer", "Slowest: " + slowAreas.map(function (area) { return area.label; }).join(", ") +
      " at " + number.format(slowest) + " days. Fastest: " + fastAreas.map(function (area) {
        return area.label;
      }).join(", ") + " (tie) at " + number.format(fastest) + " days.");
    var theme = themeColors();
    var labels = data.q5.map(function (area) { return campusChartLabel(area.label); });
    return plot("q5-chart", [{
      type: "bar", orientation: "h", y: labels,
      x: data.q5.map(function (area) { return area.days; }),
      marker: { color: data.q5.map(function (area) {
        return area.days === slowest || area.days === fastest ?
          accent[document.documentElement.dataset.theme] : theme.bar;
      }) },
      text: data.q5.map(function (area) { return number.format(area.days) + " days"; }),
      textposition: "outside", cliponaxis: false,
      customdata: data.q5.map(function (area) { return [area.label, area.count]; }),
      hovertemplate: "%{customdata[0]}<br>Median: %{x:,.1f} days<br>Valid-price sales with both dates: %{customdata[1]:,}<extra></extra>"
    }], Object.assign(layoutBase(570, { l: isCompactScreen() ? 105 : 220, r: 95, t: 12, b: 55 }), {
      showlegend: false,
      xaxis: { title: "Median days from list date to contract date", rangemode: "tozero", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: { categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true }
    }));
  }

  function renderQ6(data) {
    var high = data.q6[0];
    var low = data.q6[data.q6.length - 1];
    var highs = data.q6.filter(function (area) { return isTie(area.ratio, high.ratio); });
    var lows = data.q6.filter(function (area) { return isTie(area.ratio, low.ratio); });
    setAnswer("q6-answer", (highs.length > 1 ? "Tied highest: " : "Highest: ") +
      highs.map(function (area) { return area.label; }).join(", ") + " at " + percentTextTwoDecimals(high.ratio * 100) +
      ". " + (lows.length > 1 ? "Tied lowest: " : "Lowest: ") +
      lows.map(function (area) { return area.label; }).join(", ") + " at " + percentTextTwoDecimals(low.ratio * 100) + ".");
    var theme = themeColors();
    var labels = data.q6.map(function (area) { return campusChartLabel(area.label); });
    return plot("q6-chart", [{
      type: "bar", orientation: "h", y: labels,
      x: data.q6.map(function (area) { return area.ratio * 100; }),
      marker: { color: data.q6.map(function (area) {
        return isTie(area.ratio, high.ratio) || isTie(area.ratio, low.ratio) ?
          accent[document.documentElement.dataset.theme] : theme.bar;
      }) },
      text: data.q6.map(function (area) { return percentTextTwoDecimals(area.ratio * 100); }),
      textposition: "outside", cliponaxis: false,
      customdata: data.q6.map(function (area) { return [area.label, area.taxTotal, area.priceTotal, area.count]; }),
      hovertemplate: "%{customdata[0]}<br>Tax-to-price ratio: %{text}<br>Included annual tax total: %{customdata[1]:$,.0f}<br>Included sale-price total: %{customdata[2]:$,.0f}<br>Rows included: %{customdata[3]:,}<extra></extra>"
    }], Object.assign(layoutBase(570, { l: isCompactScreen() ? 105 : 220, r: 90, t: 12, b: 55 }), {
      showlegend: false,
      xaxis: { title: "Total annual tax ÷ total sale price", ticksuffix: "%", rangemode: "tozero", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: { categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true }
    }));
  }

  function qualityStats(rows) {
    var days = [];
    var zeroImputedDays = [];
    var missingDates = 0;
    rows.forEach(function (row) {
      var missing = !row.list_date || !row.contract_date;
      if (missing) {
        missingDates += 1;
        zeroImputedDays.push(0);
        return;
      }
      var duration = daysBetween(row.list_date, row.contract_date);
      if (Number.isFinite(duration)) {
        days.push(duration);
        zeroImputedDays.push(duration);
      }
    });
    return {
      sales: rows.length,
      missingDates: missingDates,
      missingShare: rows.length ? missingDates / rows.length * 100 : NaN,
      correctMedian: median(days),
      correctCount: days.length,
      zeroImputedMedian: median(zeroImputedDays),
      zeroImputedCount: zeroImputedDays.length,
      gap: Math.abs(median(days) - median(zeroImputedDays))
    };
  }

  function renderInsights(rows) {
    var validRows = rows.filter(function (row) { return isValidPrice(numeric(row.sale_price)); });
    var overall = qualityStats(validRows);
    var cities = Array.from(groupRows(validRows, cityName), function (entry) {
      return Object.assign({ label: entry[0] }, qualityStats(entry[1]));
    }).sort(function (left, right) {
      return right.gap - left.gap || left.label.localeCompare(right.label);
    });
    var largestGap = cities[0];
    var leaders = cities.filter(function (city) { return isTie(city.gap, largestGap.gap); });
    var citySummary = leaders.map(function (city) {
      return city.label + " (gap " + oneDecimal.format(city.gap) + " days; " +
        percentText(city.missingShare) + " missing either date; correct " +
        oneDecimal.format(city.correctMedian) + " vs zero-imputed " +
        oneDecimal.format(city.zeroImputedMedian) + " days)";
    }).join("; ");
    document.getElementById("insights-p1-summary").textContent =
      "Across " + number.format(overall.sales) + " valid-price sales, " +
      number.format(overall.missingDates) + " (" + percentText(overall.missingShare) +
      ") are missing a list date or contract date. The correct overall median is " +
      oneDecimal.format(overall.correctMedian) + " days (" +
      number.format(overall.correctCount) + " rows with both dates); treating missing dates as zero gives " +
      oneDecimal.format(overall.zeroImputedMedian) + " days (" +
      number.format(overall.zeroImputedCount) + " rows). Largest city gap: " + citySummary + ".";

    var theme = themeColors();
    var labels = cities.map(function (city) {
      return cityChartLabel(city.label) + " · " + percentText(city.missingShare) + " missing";
    });
    var winner = cities[0];
    var connectingLines = cities.map(function (city, index) {
      var highlight = isTie(city.gap, winner.gap);
      return {
        type: "scatter",
        mode: "lines",
        x: [city.zeroImputedMedian, city.correctMedian],
        y: [labels[index], labels[index]],
        line: {
          color: highlight ? accent[document.documentElement.dataset.theme] : theme.grid,
          width: highlight ? 3 : 2
        },
        customdata: [[city.label, city.missingShare, city.missingDates, city.sales, city.correctCount],
          [city.label, city.missingShare, city.missingDates, city.sales, city.correctCount]],
        hovertemplate: "%{customdata[0]}<br>Median days: %{x:.1f}<br>Missing either date: %{customdata[2]:,} of %{customdata[3]:,} (%{customdata[1]:.1f}%)<br>Rows with both dates: %{customdata[4]:,}<extra></extra>",
        showlegend: false
      };
    });
    var missingData = cities.map(function (city) {
      return [city.label, city.missingShare, city.missingDates, city.sales, city.correctCount];
    });
    var correctColor = positive[document.documentElement.dataset.theme];
    var largestGapCities = cities.filter(function (city) { return isTie(city.gap, winner.gap); });
    var traces = connectingLines.concat([
      {
        type: "scatter", mode: "markers", name: "Wrong: blanks as 0",
        x: cities.map(function (city) { return city.zeroImputedMedian; }),
        y: labels,
        marker: { color: theme.mark, size: 9, symbol: "circle" },
        customdata: missingData,
        hovertemplate: "%{customdata[0]}<br>Zero-imputed median: %{x:.1f} days<br>Missing either date: %{customdata[2]:,} of %{customdata[3]:,} (%{customdata[1]:.1f}%)<br>Rows included: %{customdata[3]:,}<extra>Wrong: blanks as 0</extra>"
      },
      {
        type: "scatter", mode: "markers", name: "Correct: rows with both dates",
        x: cities.map(function (city) { return city.correctMedian; }),
        y: labels,
        marker: { color: correctColor, size: 10, symbol: "diamond" },
        customdata: missingData,
        hovertemplate: "%{customdata[0]}<br>Correct median: %{x:.1f} days<br>Missing either date: %{customdata[2]:,} of %{customdata[3]:,} (%{customdata[1]:.1f}%)<br>Rows with both dates: %{customdata[4]:,}<extra>Correct: both dates</extra>"
      },
      {
        type: "scatter", mode: "markers", name: "Largest city gap",
        x: largestGapCities.map(function (city) { return city.correctMedian; }),
        y: largestGapCities.map(function (city) {
          return cityChartLabel(city.label) + " · " + percentText(city.missingShare) + " missing";
        }),
        marker: {
          color: accent[document.documentElement.dataset.theme],
          size: 11, symbol: "diamond"
        },
        customdata: largestGapCities.map(function (city) {
          return [city.label, city.missingShare, city.missingDates, city.sales, city.correctCount];
        }),
        hovertemplate: "%{customdata[0]}<br>Correct median: %{x:.1f} days<br>Missing either date: %{customdata[2]:,} of %{customdata[3]:,} (%{customdata[1]:.1f}%)<br>Rows with both dates: %{customdata[4]:,}<extra>Largest city gap</extra>",
        showlegend: false
      }
    ]);
    return plot("insights-p1-chart", traces, Object.assign(
      layoutBase(isCompactScreen() ? 760 : 680, {
        l: isCompactScreen() ? 150 : 220, r: 28, t: 60, b: 60
      }), {
        showlegend: true,
        legend: { orientation: "h", y: 1.12, x: 0 },
        xaxis: {
          title: "Median days on market",
          rangemode: "tozero", gridcolor: theme.grid, zerolinecolor: theme.grid
        },
        yaxis: {
          categoryorder: "array", categoryarray: labels.slice().reverse(),
          automargin: true, tickfont: { size: isCompactScreen() ? 9 : 11 }
        }
      }
    ));
  }

  function updateQ7(rows) {
    var bedroomCount = readNumberInput("q7-bedrooms");
    if (!Number.isInteger(bedroomCount)) {
      return showNoMatches("q7-chart", "q7-answer", "Choose a bedroom count to see matching sales.");
    }
    var matches = rows.filter(function (row) {
      return numeric(row.beds) === bedroomCount && isValidPrice(numeric(row.sale_price));
    });
    var cities = Array.from(groupRows(matches, cityName), function (entry) {
      var prices = entry[1].map(function (row) { return numeric(row.sale_price); });
      return { label: entry[0], median: median(prices), count: prices.length };
    }).sort(function (a, b) { return b.median - a.median || a.label.localeCompare(b.label); });
    if (!cities.length) {
      return showNoMatches("q7-chart", "q7-answer",
        "No valid-price sales were found for exactly " + number.format(bedroomCount) + " bedrooms.");
    }
    var lowest = Math.min.apply(null, cities.map(function (city) { return city.median; }));
    var lowestCities = cities.filter(function (city) { return isTie(city.median, lowest); });
    setAnswer("q7-answer", "Lowest median for exactly " + number.format(bedroomCount) +
      " bedrooms: " + lowestCities.map(function (city) {
        return city.label + " (" + salesText(city.count) + ")";
      }).join("; ") + " at " + moneyText(lowest) +
      ". Cities without matching sales are skipped.");
    var theme = themeColors();
    var labels = cities.map(cityCountChartLabel);
    return plot("q7-chart", [{
      type: "bar", orientation: "h", y: labels,
      x: cities.map(function (city) { return city.median; }),
      marker: { color: cities.map(function (city) {
        return isTie(city.median, lowest) ? accent[document.documentElement.dataset.theme] : theme.bar;
      }) },
      text: cities.map(function (city) { return moneyText(city.median); }),
      textposition: "outside", cliponaxis: false,
      customdata: cities.map(function (city) { return [city.label, city.count]; }),
      hovertemplate: "%{customdata[0]}<br>Median sale price: %{text}<br>Sales: %{customdata[1]:,}<extra></extra>"
    }], Object.assign(layoutBase(Math.max(420, cities.length * 31), {
      l: isCompactScreen() ? 155 : 250, r: 90, t: 12, b: 55
    }), {
      showlegend: false,
      xaxis: { title: "Median sale price", tickprefix: "$", tickformat: "~s", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: {
        categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true,
        tickfont: { size: isCompactScreen() ? 9 : 11 }
      }
    }));
  }

  function updateQ8(rows) {
    var minimum = readNumberInput("q8-min-price");
    var maximum = readNumberInput("q8-max-price");
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum > maximum) {
      return showNoMatches("q8-chart", "q8-answer",
        "Enter valid price bounds with the minimum no greater than the maximum.");
    }
    var eligibleMinimum = Math.max(minimum, MIN_VALID_PRICE);
    var eligibleMaximum = Math.min(maximum, MAX_VALID_PRICE);
    if (eligibleMinimum > eligibleMaximum) {
      return showNoMatches("q8-chart", "q8-answer",
        "No valid-price sales fall within those bounds. Eligible prices are $10,000 to $5,000,000.");
    }
    var datedSales = rows.filter(function (row) {
      var price = numeric(row.sale_price);
      return isValidPrice(price) && price >= eligibleMinimum && price <= eligibleMaximum &&
        Number.isFinite(daysBetween(row.list_date, row.contract_date));
    });
    var cities = Array.from(groupRows(datedSales, cityName), function (entry) {
      var days = entry[1].map(function (row) { return daysBetween(row.list_date, row.contract_date); });
      return { label: entry[0], median: median(days), count: days.length };
    }).sort(function (a, b) { return a.median - b.median || a.label.localeCompare(b.label); });
    if (!cities.length) {
      return showNoMatches("q8-chart", "q8-answer",
        "No valid-price sales in this price range have both list and contract dates.");
    }
    var shortest = cities[0].median;
    var shortestCities = cities.filter(function (city) { return isTie(city.median, shortest); });
    setAnswer("q8-answer", "Shortest median days on market: " + shortestCities.map(function (city) {
      return city.label + " (" + salesText(city.count) + ")";
    }).join("; ") + " at " + oneDecimal.format(shortest) +
      " days. Every bar uses valid-price sales in the selected inclusive range with both dates recorded.");
    var theme = themeColors();
    var labels = cities.map(cityCountChartLabel);
    return plot("q8-chart", [{
      type: "bar", orientation: "h", y: labels,
      x: cities.map(function (city) { return city.median; }),
      marker: { color: cities.map(function (city) {
        return isTie(city.median, shortest) ? accent[document.documentElement.dataset.theme] : theme.bar;
      }) },
      text: cities.map(function (city) { return oneDecimal.format(city.median) + " days"; }),
      textposition: "outside", cliponaxis: false,
      customdata: cities.map(function (city) { return [city.label, city.count]; }),
      hovertemplate: "%{customdata[0]}<br>Median days on market: %{text}<br>Sales used: %{customdata[1]:,}<extra></extra>"
    }], Object.assign(layoutBase(Math.max(420, cities.length * 31), {
      l: isCompactScreen() ? 155 : 250, r: 90, t: 12, b: 55
    }), {
      showlegend: false,
      xaxis: { title: "Median days from listing to contract", rangemode: "tozero", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: {
        categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true,
        tickfont: { size: isCompactScreen() ? 9 : 11 }
      }
    }));
  }

  function updateQ9(rows) {
    var selectedCity = document.getElementById("q9-city").value;
    var selectedYear = document.getElementById("q9-year").value;
    var monthlyCounts = Array.from({ length: 12 }, function () { return 0; });
    rows.forEach(function (row) {
      if (cityName(row) !== selectedCity || !row.sale_date ||
          row.sale_date.slice(0, 4) !== selectedYear) { return; }
      var month = Number(row.sale_date.slice(5, 7));
      if (Number.isInteger(month) && month >= 1 && month <= 12) { monthlyCounts[month - 1] += 1; }
    });
    var totalSales = monthlyCounts.reduce(function (sum, count) { return sum + count; }, 0);
    if (!totalSales) {
      return showNoMatches("q9-chart", "q9-answer",
        "No sales with a recorded sale date match " + selectedCity + " in " + selectedYear + ".");
    }
    var busiestCount = Math.max.apply(null, monthlyCounts);
    var busiestMonths = monthlyCounts.map(function (count, index) {
      return count === busiestCount ? index : -1;
    }).filter(function (index) { return index >= 0; });
    var monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    var shortMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    setAnswer("q9-answer", selectedCity + " recorded " + salesText(totalSales) + " in " +
      selectedYear + ". Busiest: " + busiestMonths.map(function (index) {
        return monthNames[index];
      }).join(", ") + " (" + number.format(busiestCount) + "). Monthly counts: " +
      monthlyCounts.map(function (count, index) {
        return monthNames[index] + " " + number.format(count);
      }).join("; ") + ".");
    var theme = themeColors();
    return plot("q9-chart", [{
      type: "bar",
      x: shortMonthNames,
      y: monthlyCounts,
      marker: { color: monthlyCounts.map(function (count) {
        return count === busiestCount ? accent[document.documentElement.dataset.theme] : theme.bar;
      }) },
      text: monthlyCounts.map(function (count) { return number.format(count); }),
      textposition: "outside",
      customdata: monthNames,
      hovertemplate: "%{customdata}<br>Sales: %{y:,}<extra></extra>"
    }], Object.assign(layoutBase(440, { l: 48, r: 20, t: 35, b: 55 }), {
      showlegend: false,
      xaxis: { title: "Month", type: "category", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: { title: "Sales with a recorded sale date", rangemode: "tozero", gridcolor: theme.grid, zerolinecolor: theme.grid }
    }));
  }

  function updateQ10(rows) {
    var campus = document.getElementById("q10-campus").value;
    var budget = readNumberInput("q10-budget");
    var minimumBedrooms = readNumberInput("q10-min-beds");
    if (!Number.isFinite(budget) || !Number.isInteger(minimumBedrooms)) {
      return showNoMatches("q10-chart", "q10-answer",
        "Enter a valid budget and a whole-number bedroom minimum.");
    }
    var matches = rows.filter(function (row) {
      var price = numeric(row.sale_price);
      return row.university === campus && isValidPrice(price) && price <= budget &&
        numeric(row.beds) >= minimumBedrooms;
    });
    var distances = matches.map(function (row) { return numeric(row.miles_to_campus); })
      .filter(Number.isFinite);
    if (!matches.length) {
      return showNoMatches("q10-chart", "q10-answer",
        "No sales match this campus, budget, and minimum bedroom count.");
    }
    if (!distances.length) {
      return showNoMatches("q10-chart", "q10-answer",
        salesText(matches.length) + (matches.length === 1 ? " matches" : " match") + ", but none have a recorded campus distance.");
    }
    var medianMiles = median(distances);
    setAnswer("q10-answer", salesText(matches.length) + (matches.length === 1 ? " matches" : " match") + ". Their median distance to " +
      campus + " is " + twoDecimals.format(medianMiles) + " miles.");
    var theme = themeColors();
    return plot("q10-chart", [{
      type: "histogram",
      x: distances,
      nbinsx: 14,
      marker: { color: theme.bar, line: { color: theme.surface, width: 1 } },
      hovertemplate: "Distance: %{x:.1f} miles<br>Sales in bin: %{y:,}<extra></extra>"
    }], Object.assign(layoutBase(440, { l: 60, r: 24, t: 42, b: 55 }), {
      showlegend: false,
      xaxis: { title: "Miles to campus", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: { title: "Matching sales", rangemode: "tozero", gridcolor: theme.grid, zerolinecolor: theme.grid },
      shapes: [{
        type: "line", xref: "x", yref: "paper",
        x0: medianMiles, x1: medianMiles, y0: 0, y1: 1,
        line: { color: accent[document.documentElement.dataset.theme], width: 3, dash: "dash" }
      }],
      annotations: [{
        x: medianMiles, y: 1, xref: "x", yref: "paper",
        text: "Median " + twoDecimals.format(medianMiles) + " mi",
        showarrow: false, xanchor: "left", yanchor: "bottom",
        font: { color: accent[document.documentElement.dataset.theme] }
      }]
    }));
  }

  function exploreExtent(rows, field) {
    var values = rows.map(function (row) { return numeric(row[field]); }).filter(Number.isFinite);
    if (!values.length) { throw new Error("No numeric values were found for " + field + "."); }
    return { min: Math.min.apply(null, values), max: Math.max.apply(null, values) };
  }

  function setExploreRange(prefix, low, high) {
    var extent = exploreExtents[prefix];
    var minimumNumber = document.getElementById("explore-" + prefix + "-min-number");
    var maximumNumber = document.getElementById("explore-" + prefix + "-max-number");
    low = Math.max(extent.min, Math.min(extent.max, low));
    high = Math.max(extent.min, Math.min(extent.max, high));
    if (low > high) { high = low; }
    minimumNumber.value = String(low);
    maximumNumber.value = String(high);
    setExploreRangeSliders(prefix, low, high);
  }

  function setExploreRangeSliders(prefix, low, high) {
    var extent = exploreExtents[prefix];
    var minimumSlider = document.getElementById("explore-" + prefix + "-min-slider");
    var maximumSlider = document.getElementById("explore-" + prefix + "-max-slider");
    low = Math.max(extent.min, Math.min(extent.max, low));
    high = Math.max(extent.min, Math.min(extent.max, high));
    if (low > high) { high = low; }
    minimumSlider.value = String(low);
    maximumSlider.value = String(high);
    var span = extent.max - extent.min || 1;
    var track = document.getElementById("explore-" + prefix + "-slider");
    track.style.setProperty("--range-start", ((low - extent.min) / span * 100) + "%");
    track.style.setProperty("--range-end", ((high - extent.min) / span * 100) + "%");
    minimumSlider.style.zIndex = low >= high - extent.step * 2 ? "4" : "3";
    maximumSlider.style.zIndex = "3";
  }

  function previewExploreRange(prefix) {
    var low = readNumberInput("explore-" + prefix + "-min-number");
    var high = readNumberInput("explore-" + prefix + "-max-number");
    if (Number.isFinite(low) && Number.isFinite(high) && low <= high) {
      setExploreRangeSliders(prefix, low, high);
    }
    applyExploreFilters(true);
  }

  function syncExploreRange(prefix, source) {
    var extent = exploreExtents[prefix];
    var low;
    var high;
    if (source === "min-slider") {
      low = numeric(document.getElementById("explore-" + prefix + "-min-slider").value);
      high = numeric(document.getElementById("explore-" + prefix + "-max-number").value);
    } else if (source === "max-slider") {
      low = numeric(document.getElementById("explore-" + prefix + "-min-number").value);
      high = numeric(document.getElementById("explore-" + prefix + "-max-slider").value);
    } else {
      low = numeric(document.getElementById("explore-" + prefix + "-min-number").value);
      high = numeric(document.getElementById("explore-" + prefix + "-max-number").value);
    }
    if (!Number.isFinite(low) || !Number.isFinite(high)) {
      applyExploreFilters(true);
      return;
    }
    low = Math.max(extent.min, Math.min(extent.max, low));
    high = Math.max(extent.min, Math.min(extent.max, high));
    if (low > high) {
      if (source === "min-slider" || source === "min-number") { high = low; }
      else { low = high; }
    }
    setExploreRange(prefix, low, high);
    applyExploreFilters(true);
  }

  function writeExploreUrl() {
    var params = new URLSearchParams(window.location.search);
    var values = {
      ex_campus: document.getElementById("explore-campus").value,
      ex_city: document.getElementById("explore-city").value,
      ex_year: document.getElementById("explore-year").value,
      ex_beds: document.getElementById("explore-beds").value,
      ex_price_min: document.getElementById("explore-price-min").value,
      ex_price_max: document.getElementById("explore-price-max").value,
      ex_miles_min: document.getElementById("explore-miles-min-number").value,
      ex_miles_max: document.getElementById("explore-miles-max-number").value,
      ex_built_min: document.getElementById("explore-built-min-number").value,
      ex_built_max: document.getElementById("explore-built-max-number").value,
      ex_basement: document.getElementById("explore-basement").value,
      ex_fireplace: document.getElementById("explore-fireplace").value
    };
    Object.keys(values).forEach(function (key) { params.set(key, values[key]); });
    var query = params.toString();
    window.history.replaceState(null, "", window.location.pathname +
      (query ? "?" + query : "") + window.location.hash);
  }

  function restoreExploreUrl(rows) {
    var params = new URLSearchParams(window.location.search);
    function choose(id, key, fallback) {
      var select = document.getElementById(id);
      var value = params.has(key) ? params.get(key) : fallback;
      select.value = Array.prototype.some.call(select.options, function (option) {
        return option.value === value;
      }) ? value : fallback;
    }
    choose("explore-campus", "ex_campus", "");
    updateExploreCities(rows, "");
    choose("explore-city", "ex_city", "");
    choose("explore-year", "ex_year", "");
    choose("explore-beds", "ex_beds", "");
    choose("explore-basement", "ex_basement", "any");
    choose("explore-fireplace", "ex_fireplace", "any");
    [
      ["explore-price-min", "ex_price_min", String(MIN_VALID_PRICE)],
      ["explore-price-max", "ex_price_max", String(MAX_VALID_PRICE)]
    ].forEach(function (entry) {
      var value = params.has(entry[1]) ? params.get(entry[1]) : entry[2];
      document.getElementById(entry[0]).value = value;
    });
    [
      ["miles", "ex_miles_min", "ex_miles_max"],
      ["built", "ex_built_min", "ex_built_max"]
    ].forEach(function (entry) {
      var extent = exploreExtents[entry[0]];
      var low = params.has(entry[1]) ? Number(params.get(entry[1])) : extent.min;
      var high = params.has(entry[2]) ? Number(params.get(entry[2])) : extent.max;
      setExploreRange(entry[0], Number.isFinite(low) ? low : extent.min,
        Number.isFinite(high) ? high : extent.max);
    });
  }

  function updateExploreCities(rows, selectedCity) {
    var campus = document.getElementById("explore-campus").value;
    var cities = Array.from(new Set(rows.filter(function (row) {
      return !campus || row.university === campus;
    }).map(cityName))).sort(function (a, b) { return a.localeCompare(b); });
    fillSelect("explore-city", [""].concat(cities), selectedCity || "");
    var citySelect = document.getElementById("explore-city");
    citySelect.options[0].textContent = "Any city";
  }

  function exploreFilterCount(state) {
    var count = 0;
    if (state.campus) { count += 1; }
    if (state.city) { count += 1; }
    if (state.year) { count += 1; }
    if (state.bedrooms) { count += 1; }
    if (!Number.isFinite(state.priceMin) || !Number.isFinite(state.priceMax) ||
        state.priceMin > MIN_VALID_PRICE || state.priceMax < MAX_VALID_PRICE) { count += 1; }
    if (state.milesMin > exploreExtents.miles.min || state.milesMax < exploreExtents.miles.max) { count += 1; }
    if (state.builtMin > exploreExtents.built.min || state.builtMax < exploreExtents.built.max) { count += 1; }
    if (state.basement !== "any") { count += 1; }
    if (state.fireplace !== "any") { count += 1; }
    return count;
  }

  function setExploreMetric(id, value, scopeId, scope) {
    document.getElementById(id).textContent = value;
    document.getElementById(scopeId).textContent = scope;
  }

  function summarizeExploreRows(rows) {
    var prices = rows.map(function (row) { return numeric(row.sale_price); }).filter(Number.isFinite);
    var days = rows.map(function (row) {
      return daysBetween(row.list_date, row.contract_date);
    }).filter(Number.isFinite);
    var pricesPerSquareFoot = rows.map(function (row) {
      var area = numeric(row.living_area_sqft);
      return area > 0 ? numeric(row.sale_price) / area : NaN;
    }).filter(Number.isFinite);
    return {
      sales: rows.length,
      medianPrice: median(prices),
      medianDays: median(days),
      daysCount: days.length,
      medianPpsf: median(pricesPerSquareFoot),
      ppsfCount: pricesPerSquareFoot.length
    };
  }

  function renderExploreComparePlace(prefix, place, summary) {
    document.getElementById("explore-compare-" + prefix + "-name").textContent = place;
    var emptyMessage = document.getElementById("explore-compare-" + prefix + "-empty");
    emptyMessage.textContent = summary.sales ? "" : "No sales match the current filters.";
    var definitions = [
      { key: "sales", value: summary.sales, display: number.format(summary.sales), scope: "valid-price sales" },
      { key: "price", value: summary.medianPrice, display: Number.isFinite(summary.medianPrice) ? moneyText(summary.medianPrice) : "—", scope: "from " + salesText(summary.sales) + " (valid price)" },
      { key: "days", value: summary.medianDays, display: Number.isFinite(summary.medianDays) ? oneDecimal.format(summary.medianDays) + " days" : "—", scope: "from " + salesText(summary.daysCount) + " with both dates" },
      { key: "ppsft", value: summary.medianPpsf, display: Number.isFinite(summary.medianPpsf) ? moneyText(summary.medianPpsf) + " /sq ft" : "—", scope: "from " + salesText(summary.ppsfCount) + " with living area > 0 sq ft" }
    ];
    definitions.forEach(function (item) {
      document.getElementById("explore-compare-" + prefix + "-" + item.key).textContent = item.display;
      document.getElementById("explore-compare-" + prefix + "-" + item.key + "-scope").textContent = item.scope;
      document.getElementById("explore-compare-" + prefix + "-" + item.key + "-badge").textContent = "";
      document.getElementById("explore-compare-" + prefix + "-" + item.key + "-badge").classList.remove("tie");
      document.getElementById("explore-compare-" + prefix + "-" + item.key).classList.remove("compare-higher");
    });
    return definitions;
  }

  function renderExploreComparison(rows) {
    var kind = document.getElementById("explore-compare-kind").value;
    var placeA = document.getElementById("explore-compare-a").value;
    var placeB = document.getElementById("explore-compare-b").value;
    var keyOf = kind === "campus" ? function (row) { return row.university; } : cityName;
    var summaryA = summarizeExploreRows(rows.filter(function (row) { return keyOf(row) === placeA; }));
    var summaryB = summarizeExploreRows(rows.filter(function (row) { return keyOf(row) === placeB; }));
    var metricsA = renderExploreComparePlace("a", placeA, summaryA);
    var metricsB = renderExploreComparePlace("b", placeB, summaryB);
    metricsA.forEach(function (metric, index) {
      var other = metricsB[index];
      var valueA = metric.value;
      var valueB = other.value;
      if (!Number.isFinite(valueA) || !Number.isFinite(valueB)) { return; }
      var badgeA = document.getElementById("explore-compare-a-" + metric.key + "-badge");
      var badgeB = document.getElementById("explore-compare-b-" + metric.key + "-badge");
      if (isTie(valueA, valueB)) {
        badgeA.textContent = "Tie";
        badgeB.textContent = "Tie";
        badgeA.classList.add("tie");
        badgeB.classList.add("tie");
      } else {
        var winnerPrefix = valueA > valueB ? "a" : "b";
        document.getElementById("explore-compare-" + winnerPrefix + "-" + metric.key).classList.add("compare-higher");
        document.getElementById("explore-compare-" + winnerPrefix + "-" + metric.key + "-badge").textContent = "Higher";
      }
    });
    document.getElementById("explore-compare-message").textContent = rows.length ?
      "Comparison uses the current Explore filters; the higher value is highlighted for each measure." :
      "No sales match the current Explore filters. Try broadening the filters to compare these places.";
  }

  function setupExploreComparison(rows) {
    var kindSelect = document.getElementById("explore-compare-kind");
    function updatePlaces() {
      var kind = kindSelect.value;
      var values = Array.from(new Set(rows.map(kind === "campus" ?
        function (row) { return row.university; } : cityName))).filter(Boolean)
        .sort(function (a, b) { return a.localeCompare(b); });
      var currentA = document.getElementById("explore-compare-a").value;
      var currentB = document.getElementById("explore-compare-b").value;
      fillSelect("explore-compare-a", values, values.indexOf(currentA) >= 0 ? currentA : values[0]);
      fillSelect("explore-compare-b", values, values.indexOf(currentB) >= 0 ? currentB : values[1] || values[0]);
    }
    kindSelect.addEventListener("change", function () {
      updatePlaces();
      renderExploreComparison(exploreMatches);
    });
    ["explore-compare-a", "explore-compare-b"].forEach(function (id) {
      document.getElementById(id).addEventListener("change", function () {
        renderExploreComparison(exploreMatches);
      });
    });
    updatePlaces();
  }

  function cityResultsForExplore(rows) {
    return Array.from(groupRows(rows, cityName), function (entry) {
      var campuses = Array.from(new Set(entry[1].map(function (row) { return row.university; })))
        .filter(Boolean).sort(function (a, b) { return a.localeCompare(b); });
      return Object.assign({
        city: entry[0],
        campus: campuses.map(campusChartLabel).join(" / ")
      }, summarizeExploreRows(entry[1]));
    });
  }

  function updateExploreSortControls() {
    Array.prototype.forEach.call(document.querySelectorAll(".sort-button"), function (button) {
      var active = button.dataset.sortKey === exploreSort.key;
      var direction = active ? (exploreSort.direction === "asc" ? "ascending" : "descending") : "none";
      button.closest("th").setAttribute("aria-sort", direction);
      button.querySelector(".sort-icon").dataset.direction = direction;
      button.setAttribute("aria-label", "Sort by " + button.textContent.trim() +
        (active ? ", currently " + (exploreSort.direction === "asc" ? "ascending" : "descending") : ""));
    });
  }

  function sortedCityResults(rows) {
    var direction = exploreSort.direction === "asc" ? 1 : -1;
    return rows.slice().sort(function (left, right) {
      var leftValue = left[exploreSort.key];
      var rightValue = right[exploreSort.key];
      if (typeof leftValue === "number" && typeof rightValue === "number") {
        if (!Number.isFinite(leftValue) && Number.isFinite(rightValue)) { return 1; }
        if (Number.isFinite(leftValue) && !Number.isFinite(rightValue)) { return -1; }
        if (Number.isFinite(leftValue) && Number.isFinite(rightValue) && leftValue !== rightValue) {
          return (leftValue - rightValue) * direction;
        }
      } else if (leftValue !== rightValue) {
        return String(leftValue).localeCompare(String(rightValue)) * direction;
      }
      return left.city.localeCompare(right.city);
    });
  }

  function renderExploreTable(rows) {
    var cities = sortedCityResults(cityResultsForExplore(rows));
    var body = document.getElementById("explore-table-body");
    body.textContent = "";
    cities.forEach(function (city) {
      var row = document.createElement("tr");
      [
        city.city,
        city.campus || "—",
        number.format(city.sales),
        Number.isFinite(city.medianPrice) ? moneyText(city.medianPrice) : "—",
        Number.isFinite(city.medianDays) ? oneDecimal.format(city.medianDays) + " days" : "—",
        Number.isFinite(city.medianPpsf) ? moneyText(city.medianPpsf) : "—"
      ].forEach(function (value) {
        var cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
    document.getElementById("explore-table-count").textContent =
      number.format(cities.length) + " cities from " + number.format(rows.length) +
      " matching valid-price sales.";
    var empty = document.getElementById("explore-table-message");
    empty.hidden = cities.length > 0;
    empty.textContent = cities.length ? "" : "No city rows match the current Explore filters.";
    updateExploreSortControls();
  }

  function setupExploreTable() {
    Array.prototype.forEach.call(document.querySelectorAll(".sort-button"), function (button) {
      button.addEventListener("click", function () {
        var key = button.dataset.sortKey;
        if (exploreSort.key === key) {
          exploreSort.direction = exploreSort.direction === "asc" ? "desc" : "asc";
        } else {
          exploreSort.key = key;
          exploreSort.direction = key === "city" || key === "campus" ? "asc" : "desc";
        }
        renderExploreTable(exploreMatches);
      });
    });
    updateExploreSortControls();
  }

  function updateExploreMapTheme() {
    if (!exploreMap || !window.L || exploreTileLayer) { return; }
    exploreTileLayer = window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(exploreMap);
  }

  function updateExploreMap(rows, selectedCity) {
    var mapMessage = document.getElementById("explore-map-message");
    exploreVisibleRows = rows;
    exploreSelectedCity = selectedCity;
    if (!exploreMap || !exploreMarkers) { return; }
    exploreMarkers.clearLayers();
    var coordinateGroups = groupRows(rows, cityName);
    coordinateGroups.forEach(function (cityRows, city) {
      var latitudes = cityRows.map(function (row) { return numeric(row.latitude); }).filter(Number.isFinite);
      var longitudes = cityRows.map(function (row) { return numeric(row.longitude); }).filter(Number.isFinite);
      if (!latitudes.length || !longitudes.length) { return; }
      var latitude = median(latitudes);
      var longitude = median(longitudes);
      var selected = city === selectedCity;
      var color = selected ? accent[document.documentElement.dataset.theme] : colors[
        document.documentElement.dataset.theme === "dark" ? "dark" : "light"
      ].bar;
      var popup = document.createElement("div");
      var popupTitle = document.createElement("strong");
      popupTitle.textContent = city;
      var popupCount = document.createElement("div");
      popupCount.textContent = number.format(cityRows.length) +
        (cityRows.length === 1 ? " matching sale" : " matching sales");
      popup.appendChild(popupTitle);
      popup.appendChild(popupCount);
      var marker = window.L.circleMarker([latitude, longitude], {
        radius: selected ? 20 : 18, color: color, weight: 4,
        fillColor: color, fillOpacity: 0.85, title: city
      }).bindTooltip(city, {
        direction: "top", sticky: true, permanent: selected, opacity: 0.95
      }).bindPopup(popup);
      marker.on("click", function () {
        var citySelect = document.getElementById("explore-city");
        citySelect.value = citySelect.value === city ? "" : city;
        applyExploreFilters(true);
      });
      marker.on("add", function () {
        var path = marker.getElement();
        if (!path) { return; }
        path.setAttribute("role", "button");
        path.setAttribute("tabindex", "0");
        path.setAttribute("aria-label", city + ", " + number.format(cityRows.length) + " matching sales");
        path.addEventListener("keydown", function (event) {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            marker.fire("click");
          }
        });
      });
      marker.addTo(exploreMarkers);
    });
    var markerCount = exploreMarkers.getLayers().length;
    mapMessage.hidden = markerCount > 0;
    mapMessage.textContent = markerCount ? "" : "No matching sales with coordinates to display on the map.";
    if (markerCount === 1) {
      exploreMap.setView(exploreMarkers.getLayers()[0].getLatLng(), 9);
    } else if (markerCount > 1) {
      var campusSelected = Boolean(document.getElementById("explore-campus").value);
      exploreMap.fitBounds(exploreMarkers.getBounds(), {
        padding: [18, 18], maxZoom: campusSelected ? 12 : 8
      });
    }
    window.setTimeout(function () { exploreMap.invalidateSize(); }, 0);
  }

  function applyExploreFilters(writeAddress) {
    refreshMoneyHints();
    var state = {
      campus: document.getElementById("explore-campus").value,
      city: document.getElementById("explore-city").value,
      year: document.getElementById("explore-year").value,
      bedrooms: document.getElementById("explore-beds").value,
      priceMin: readNumberInput("explore-price-min"),
      priceMax: readNumberInput("explore-price-max"),
      milesMin: readNumberInput("explore-miles-min-number"),
      milesMax: readNumberInput("explore-miles-max-number"),
      builtMin: readNumberInput("explore-built-min-number"),
      builtMax: readNumberInput("explore-built-max-number"),
      basement: document.getElementById("explore-basement").value,
      fireplace: document.getElementById("explore-fireplace").value
    };
    if (writeAddress) { writeExploreUrl(); }
    var message = document.getElementById("explore-message");
    var invalid = !Number.isFinite(state.priceMin) || !Number.isFinite(state.priceMax) ||
      state.priceMin > state.priceMax ||
      !Number.isFinite(state.milesMin) || !Number.isFinite(state.milesMax) ||
      state.milesMin > state.milesMax ||
      !Number.isFinite(state.builtMin) || !Number.isFinite(state.builtMax) ||
      state.builtMin > state.builtMax;
    if (invalid) {
      message.textContent = "Enter complete numeric ranges with each minimum no greater than its maximum.";
      message.hidden = false;
      document.getElementById("explore-match-count").textContent = "Complete the filter ranges to see matching sales.";
      setExploreMetric("explore-sales", "—", "explore-sales-scope", "range values are incomplete");
      setExploreMetric("explore-price", "—", "explore-price-scope", "range values are incomplete");
      setExploreMetric("explore-dom", "—", "explore-dom-scope", "range values are incomplete");
      setExploreMetric("explore-ppsft", "—", "explore-ppsft-scope", "range values are incomplete");
      exploreVisibleRows = [];
      exploreSelectedCity = "";
      if (exploreMarkers) { exploreMarkers.clearLayers(); }
      document.getElementById("explore-map-message").hidden = false;
      document.getElementById("explore-map-message").textContent = "Complete the filter ranges to update the map.";
      exploreMatches = [];
      renderExploreComparison(exploreMatches);
      renderExploreTable(exploreMatches);
      return;
    }
    message.hidden = true;
    var matches = exploreRows.filter(function (row) {
      var price = numeric(row.sale_price);
      if (!isValidPrice(price) || price < state.priceMin || price > state.priceMax) { return false; }
      if (state.campus && row.university !== state.campus) { return false; }
      if (state.city && cityName(row) !== state.city) { return false; }
      if (state.year && (!row.sale_date || row.sale_date.slice(0, 4) !== state.year)) { return false; }
      if (state.bedrooms && numeric(row.beds) !== Number(state.bedrooms)) { return false; }
      if (state.milesMin > exploreExtents.miles.min || state.milesMax < exploreExtents.miles.max) {
        var distance = numeric(row.miles_to_campus);
        if (!Number.isFinite(distance) || distance < state.milesMin || distance > state.milesMax) { return false; }
      }
      if (state.builtMin > exploreExtents.built.min || state.builtMax < exploreExtents.built.max) {
        var yearBuilt = numeric(row.year_built);
        if (!Number.isFinite(yearBuilt) || yearBuilt < state.builtMin || yearBuilt > state.builtMax) { return false; }
      }
      if (state.basement !== "any" &&
          (state.basement === "unknown" ? row.has_basement !== "" : row.has_basement !== state.basement)) { return false; }
      if (state.fireplace !== "any" &&
          (state.fireplace === "unknown" ? row.has_fireplace !== "" : row.has_fireplace !== state.fireplace)) { return false; }
      return true;
    });
    exploreMatches = matches;
    var activeCount = exploreFilterCount(state);
    document.getElementById("explore-match-count").textContent =
      number.format(matches.length) + " of " + number.format(exploreValidPriceCount) +
      " valid-price sales match, " + number.format(activeCount) +
      (activeCount === 1 ? " filter on." : " filters on.");
    document.getElementById("explore-filter-summary").textContent = number.format(activeCount) + " on";

    var summary = summarizeExploreRows(matches);
    setExploreMetric("explore-sales", number.format(summary.sales),
      "explore-sales-scope", "from all matching valid-price sales");
    setExploreMetric("explore-price", Number.isFinite(summary.medianPrice) ? moneyText(summary.medianPrice) : "—",
      "explore-price-scope", "from " + salesText(summary.sales) + " (valid price)");
    setExploreMetric("explore-dom", Number.isFinite(summary.medianDays) ? oneDecimal.format(summary.medianDays) + " days" : "—",
      "explore-dom-scope", "from " + salesText(summary.daysCount) + " with both dates");
    setExploreMetric("explore-ppsft", Number.isFinite(summary.medianPpsf) ? moneyText(summary.medianPpsf) : "—",
      "explore-ppsft-scope", "from " + salesText(summary.ppsfCount) + " with living area > 0 sq ft");
    renderExploreComparison(matches);
    renderExploreTable(matches);
    if (!matches.length) {
      message.textContent = "No sales match these Explore filters. Try broadening one or more settings.";
      message.hidden = false;
    }
    updateExploreMap(matches, state.city);
  }

  function setupExplore(rows) {
    exploreRows = rows.slice();
    exploreValidPriceCount = rows.filter(function (row) {
      return isValidPrice(numeric(row.sale_price));
    }).length;
    var campuses = Array.from(new Set(rows.map(function (row) { return row.university; }).filter(Boolean)))
      .sort(function (a, b) { return a.localeCompare(b); });
    var years = Array.from(new Set(rows.map(function (row) {
      return row.sale_date ? row.sale_date.slice(0, 4) : "";
    }).filter(function (year) { return /^\d{4}$/.test(year); }))).sort();
    var bedrooms = Array.from(new Set(rows.map(function (row) { return numeric(row.beds); })
      .filter(Number.isInteger))).sort(function (a, b) { return a - b; });
    fillSelect("explore-campus", [""].concat(campuses), "");
    document.getElementById("explore-campus").options[0].textContent = "Any campus area";
    fillSelect("explore-city", [""].concat(Array.from(new Set(rows.map(cityName))).sort()), "");
    document.getElementById("explore-city").options[0].textContent = "Any city";
    fillSelect("explore-year", [""].concat(years), "");
    document.getElementById("explore-year").options[0].textContent = "Any year";
    fillSelect("explore-beds", [""].concat(bedrooms), "");
    document.getElementById("explore-beds").options[0].textContent = "Any bedrooms";

    exploreExtents.miles = exploreExtent(rows, "miles_to_campus");
    exploreExtents.miles.step = 0.1;
    exploreExtents.built = exploreExtent(rows, "year_built");
    exploreExtents.built.step = 1;
    [
      ["miles", 0.1],
      ["built", 1]
    ].forEach(function (entry) {
      var extent = exploreExtents[entry[0]];
      var lowSlider = document.getElementById("explore-" + entry[0] + "-min-slider");
      var highSlider = document.getElementById("explore-" + entry[0] + "-max-slider");
      var lowNumber = document.getElementById("explore-" + entry[0] + "-min-number");
      var highNumber = document.getElementById("explore-" + entry[0] + "-max-number");
      [lowSlider, highSlider].forEach(function (input) {
        input.min = String(extent.min);
        input.max = String(extent.max);
        input.step = String(entry[1]);
      });
      [lowNumber, highNumber].forEach(function (input) {
        input.min = String(extent.min);
        input.max = String(extent.max);
        input.step = "any";
      });
      setExploreRange(entry[0], extent.min, extent.max);
      lowSlider.addEventListener("input", function () { syncExploreRange(entry[0], "min-slider"); });
      highSlider.addEventListener("input", function () { syncExploreRange(entry[0], "max-slider"); });
      lowNumber.addEventListener("input", function () { previewExploreRange(entry[0]); });
      highNumber.addEventListener("input", function () { previewExploreRange(entry[0]); });
      lowNumber.addEventListener("change", function () { syncExploreRange(entry[0], "min-number"); });
      highNumber.addEventListener("change", function () { syncExploreRange(entry[0], "max-number"); });
    });
    restoreExploreUrl(rows);
    setupExploreComparison(rows);
    setupExploreTable();

    if (window.L) {
      exploreMap = window.L.map("explore-map", { scrollWheelZoom: false, tap: true }).setView([39, -98], 4);
      exploreMarkers = window.L.featureGroup().addTo(exploreMap);
      updateExploreMapTheme();
    } else {
      var missingMap = document.getElementById("explore-map-message");
      missingMap.hidden = false;
      missingMap.textContent = "The map library did not load. Check your connection and reload to use the map.";
    }

    document.getElementById("explore-campus").addEventListener("change", function () {
      updateExploreCities(rows, "");
      applyExploreFilters(true);
    });
    document.getElementById("explore-city").addEventListener("change", function () {
      applyExploreFilters(true);
    });
    ["explore-year", "explore-beds", "explore-basement", "explore-fireplace"].forEach(function (id) {
      document.getElementById(id).addEventListener("change", function () { applyExploreFilters(true); });
    });
    ["explore-price-min", "explore-price-max"].forEach(function (id) {
      document.getElementById(id).addEventListener("input", function () { applyExploreFilters(true); });
    });
    document.getElementById("explore-reset").addEventListener("click", function () {
      document.getElementById("explore-campus").value = "";
      updateExploreCities(rows, "");
      document.getElementById("explore-city").value = "";
      document.getElementById("explore-year").value = "";
      document.getElementById("explore-beds").value = "";
      document.getElementById("explore-price-min").value = String(MIN_VALID_PRICE);
      document.getElementById("explore-price-max").value = String(MAX_VALID_PRICE);
      setExploreRange("miles", exploreExtents.miles.min, exploreExtents.miles.max);
      setExploreRange("built", exploreExtents.built.min, exploreExtents.built.max);
      document.getElementById("explore-basement").value = "any";
      document.getElementById("explore-fireplace").value = "any";
      document.getElementById("explore-copy-status").textContent = "";
      applyExploreFilters(true);
    });
    document.getElementById("explore-copy").addEventListener("click", function () {
      writeExploreUrl();
      var copyStatus = document.getElementById("explore-copy-status");
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        copyStatus.textContent = "Clipboard access is unavailable in this browser.";
        return;
      }
      navigator.clipboard.writeText(window.location.href).then(function () {
        copyStatus.textContent = "Link copied.";
      }).catch(function () {
        copyStatus.textContent = "The link could not be copied. Copy it from the address bar.";
      });
    });
    window.addEventListener("popstate", function () {
      restoreExploreUrl(rows);
      applyExploreFilters(false);
    });
    applyExploreFilters(false);
  }

  function renderDynamicQuestions(rows) {
    return Promise.all([updateQ7(rows), updateQ8(rows), updateQ9(rows), updateQ10(rows)]);
  }

  function setupDynamicQuestions(rows) {
    var bedrooms = Array.from(new Set(rows.map(function (row) { return numeric(row.beds); })
      .filter(Number.isInteger))).sort(function (a, b) { return a - b; });
    var cities = Array.from(new Set(rows.map(cityName))).sort(function (a, b) { return a.localeCompare(b); });
    var years = Array.from(new Set(rows.map(function (row) {
      return row.sale_date ? row.sale_date.slice(0, 4) : "";
    }).filter(function (year) { return /^\d{4}$/.test(year); }))).sort();
    var campuses = Array.from(new Set(rows.map(function (row) {
      return row.university;
    }).filter(Boolean))).sort(function (a, b) { return a.localeCompare(b); });

    fillSelect("q7-bedrooms", bedrooms, 3);
    fillSelect("q9-city", cities, "Champaign, IL");
    fillSelect("q9-year", years, "2025");
    fillSelect("q10-campus", campuses, "University of Illinois Urbana-Champaign");

    document.getElementById("q7-bedrooms").addEventListener("change", function () {
      updateQ7(rows).catch(fail);
    });
    ["q8-min-price", "q8-max-price"].forEach(function (id) {
      document.getElementById(id).addEventListener("input", function () { updateQ8(rows).catch(fail); });
    });
    ["q9-city", "q9-year"].forEach(function (id) {
      document.getElementById(id).addEventListener("change", function () { updateQ9(rows).catch(fail); });
    });
    document.getElementById("q10-campus").addEventListener("change", function () {
      updateQ10(rows).catch(fail);
    });
    ["q10-budget", "q10-min-beds"].forEach(function (id) {
      document.getElementById(id).addEventListener("input", function () { updateQ10(rows).catch(fail); });
    });
    return renderDynamicQuestions(rows);
  }

  function render(data) {
    return Promise.all([
      renderQ1(data), renderQ2(data), renderQ3(data),
      renderQ4(data), renderQ5(data), renderQ6(data)
    ]);
  }

  function renderAllCharts() {
    return Promise.all([
      render(window.analysisData),
      renderInsights(window.analysisRows),
      renderDynamicQuestions(window.analysisRows)
    ]);
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    var button = document.getElementById("theme-toggle");
    var dark = theme === "dark";
    button.textContent = dark ? "Light mode" : "Dark mode";
    button.setAttribute("aria-label", "Switch to " + (dark ? "light" : "dark") + " mode");
    updateExploreMapTheme();
    if (exploreMap) { updateExploreMap(exploreVisibleRows, exploreSelectedCity); }
  }

  function fail(error) {
    status.classList.add("error");
    status.textContent = "The analysis could not be loaded: " + error.message;
  }

  var media = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
  setTheme(media && media.matches ? "dark" : "light");
  document.getElementById("theme-toggle").addEventListener("click", function () {
    var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (window.analysisData) {
      renderAllCharts().catch(fail);
    }
  });
  var moneyHintRefreshers = ["explore-price-min", "explore-price-max", "q8-min-price", "q8-max-price", "q10-budget"].map(attachMoneyHint);
  function refreshMoneyHints() { (moneyHintRefreshers || []).forEach(function (refresh) { refresh(); }); }
  var filterPanel = document.getElementById("explore-filters");
  var compactFilters = window.matchMedia && window.matchMedia("(max-width: 560px)");
  function syncFilterPanel() {
    filterPanel.open = !(compactFilters && compactFilters.matches);
  }
  syncFilterPanel();
  if (compactFilters && compactFilters.addEventListener) {
    compactFilters.addEventListener("change", syncFilterPanel);
  }
  var resizeTimer;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      if (window.analysisData) { renderAllCharts().catch(fail); }
      if (exploreMap) { exploreMap.invalidateSize(); }
    }, 160);
  });

  if (!window.Plotly) {
    fail(new Error("The chart library did not load. Check your connection and reload the page."));
    return;
  }
  fetch("data/college_town_home_sales.csv")
    .then(function (response) {
      if (!response.ok) { throw new Error("CSV request failed (HTTP " + response.status + ")."); }
      return response.text();
    })
    .then(function (text) {
      var rows = parseCsv(text);
      if (!rows.length) { throw new Error("No sale rows were found in the CSV."); }
      window.analysisRows = rows;
      window.analysisData = computeQuestions(rows);
      setupExplore(rows);
      return Promise.all([render(window.analysisData), renderInsights(rows), setupDynamicQuestions(rows)]).then(function () {
        status.textContent = "Loaded " + number.format(rows.length) + " sale rows. All answers are calculated from the data in your browser.";
        window.setTimeout(function () { status.hidden = true; }, 1800);
      });
    })
    .catch(fail);
}());
