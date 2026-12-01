(function () {
  "use strict";

  var MIN_VALID_PRICE = 10_000;
  var MAX_VALID_PRICE = 5_000_000;
  var colors = {
    light: { text: "#17212b", muted: "#566575", grid: "#dfe5ec", surface: "#ffffff", bar: "#52789b" },
    dark: { text: "#edf3f8", muted: "#b2c0cc", grid: "#344452", surface: "#18232d", bar: "#779bbd" }
  };
  var accent = { light: "#bd5700", dark: "#ffad5c" };
  var positive = { light: "#176f65", dark: "#62cbbb" };
  var negative = { light: "#bb3e48", dark: "#ff8585" };
  var money = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 0
  });
  var number = new Intl.NumberFormat("en-US");
  var oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  var twoDecimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  var status = document.getElementById("status");
  var campusShortNames = {
    "Purdue University": "Purdue",
    "The Pennsylvania State University": "Penn State",
    "The University of Iowa": "Iowa",
    "The University of North Carolina at Chapel Hill": "UNC Chapel Hill",
    "University of California, Davis": "UC Davis",
    "University of Florida": "Florida",
    "University of Georgia": "Georgia",
    "University of Illinois Urbana-Champaign": "Illinois",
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
      font: { color: theme.text, family: "system-ui, sans-serif", size: 12 },
      margin: margin || { l: 220, r: 38, t: 24, b: 55 },
      xaxis: { gridcolor: theme.grid, zerolinecolor: theme.grid, automargin: true },
      yaxis: { gridcolor: theme.grid, zerolinecolor: theme.grid, automargin: true },
      hoverlabel: { bgcolor: theme.surface, font: { color: theme.text } }
    };
  }

  function plot(id, traces, layout) {
    document.getElementById(id).hidden = false;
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
        y: labels, marker: { color: theme.bar, size: 10, symbol: "circle" },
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
        textfont: { color: city.rankChange ? accent[document.documentElement.dataset.theme] : theme.muted, size: city.rankChange ? 10 : 8 },
        cliponaxis: false,
        customdata: [[city.label, city.allMean, city.rankAll], [city.label, city.validMean, city.rankValid]],
        hovertemplate: "%{customdata[0]}<br>%{x}<br>Rank: %{customdata[2]}<br>Mean sale price: %{customdata[1]:$,.0f}<extra></extra>",
        showlegend: false
      };
    });
    var compact = isCompactScreen();
    return plot("q3-chart", traces, Object.assign(layoutBase(compact ? 690 : 610, { l: 48, r: 48, t: 12, b: 70 }), {
      xaxis: { type: "category", categoryorder: "array", categoryarray: ["All rows", "Valid prices only"], gridcolor: theme.grid, zerolinecolor: theme.grid },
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
        return city.label + " (" + number.format(city.count) + " sales)";
      }).join("; ") + " at " + moneyText(lowest) +
      ". Cities without matching sales are skipped.");
    var theme = themeColors();
    var labels = cities.map(function (city) { return cityChartLabel(city.label); });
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
      l: isCompactScreen() ? 105 : 180, r: 90, t: 12, b: 55
    }), {
      showlegend: false,
      xaxis: { title: "Median sale price", tickprefix: "$", tickformat: "~s", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: { categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true }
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
      return city.label + " (" + number.format(city.count) + " sales)";
    }).join("; ") + " at " + oneDecimal.format(shortest) +
      " days. Every bar uses valid-price sales in the selected inclusive range with both dates recorded.");
    var theme = themeColors();
    var labels = cities.map(function (city) { return cityChartLabel(city.label); });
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
      l: isCompactScreen() ? 105 : 180, r: 90, t: 12, b: 55
    }), {
      showlegend: false,
      xaxis: { title: "Median days from listing to contract", rangemode: "tozero", gridcolor: theme.grid, zerolinecolor: theme.grid },
      yaxis: { categoryorder: "array", categoryarray: labels.slice().reverse(), automargin: true }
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
    setAnswer("q9-answer", selectedCity + " recorded " + number.format(totalSales) + " sales in " +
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
        number.format(matches.length) + " sales match, but none have a recorded campus distance.");
    }
    var medianMiles = median(distances);
    setAnswer("q10-answer", number.format(matches.length) + " sales match. Their median distance to " +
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
      renderDynamicQuestions(window.analysisRows)
    ]);
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    var button = document.getElementById("theme-toggle");
    var dark = theme === "dark";
    button.textContent = dark ? "Light mode" : "Dark mode";
    button.setAttribute("aria-label", "Switch to " + (dark ? "light" : "dark") + " mode");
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
  var resizeTimer;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      if (window.analysisData) { renderAllCharts().catch(fail); }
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
      return Promise.all([render(window.analysisData), setupDynamicQuestions(rows)]).then(function () {
        status.textContent = "Loaded " + number.format(rows.length) + " sale rows. All answers are calculated from the data in your browser.";
        window.setTimeout(function () { status.hidden = true; }, 1800);
      });
    })
    .catch(fail);
}());
