(function () {
  const DATA = window.ANALYTICS_DATA;
  if (!DATA) return;

  const fmtUSD = (v) =>
    "$" + Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const fmtUSD2 = (v) =>
    "$" + Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtInt = (v) => Number(v || 0).toLocaleString("en-US");
  const fmtPct = (v) => Number(v || 0).toFixed(2) + "%";

  const COLORS = {
    navy: "#1b365d",
    blue: "#2b6cb0",
    teal: "#0d9488",
    amber: "#d97706",
    red: "#dc2626",
    slate: "#64748b",
  };

  // 1. Render Global KPI Cards
  const k = DATA.kpis;
  const globalCards = [
    { label: "Ending Inventory Value", val: fmtUSD2(k.inventory_value), sub: `${fmtInt(k.total_stock_units)} units across 5 hubs`, cls: "" },
    { label: "Inventory Turnover / DOH", val: `${k.inventory_turnover}x / ${k.days_on_hand}d`, sub: `COGS: ${fmtUSD(k.annual_cogs)}`, cls: "good" },
    { label: "Stockout Rate", val: fmtPct(k.stockout_rate_pct), sub: `${fmtInt(k.stockout_positions)} / ${fmtInt(k.total_positions)} positions at 0`, cls: "risk" },
    { label: "Reorder Alerts Needed", val: fmtInt(k.reorder_alert_positions), sub: `Est. Cost: ${fmtUSD(k.suggested_reorder_cost)}`, cls: "warn" },
    { label: "Slow-Moving (>90d Idle)", val: fmtUSD(k.slow_moving_value), sub: `${fmtInt(k.slow_moving_positions)} SKU-warehouse items`, cls: "warn" },
    { label: "Active PO Spend (FY25)", val: fmtUSD(k.total_po_value), sub: `${fmtInt(k.active_pos)} POs | ${fmtInt(k.total_grns_clean)} GRNs`, cls: "" },
    { label: "Pending PO Commitment", val: fmtUSD(k.pending_po_value), sub: `${fmtInt(k.pending_po_qty)} unreceived units`, cls: "warn" },
    { label: "Supplier OTIF %", val: fmtPct(k.overall_otif_pct), sub: `On-Time ${fmtPct(k.overall_on_time_pct)} | In-Full ${fmtPct(k.overall_in_full_pct)}`, cls: "good" },
    { label: "PO–GRN Exceptions", val: fmtInt(k.reconciliation_exceptions), sub: `${fmtInt(k.split_grn_pos)} multi-GRN POs reconciled`, cls: "risk" },
    { label: "Data Quality Remediated", val: `${k.dq_defects_remediated} / 50`, sub: "29 / 29 validation checks passed", cls: "good" },
  ];

  document.getElementById("global-kpi-grid").innerHTML = globalCards
    .map(
      (c) => `
      <div class="kpi-card ${c.cls}">
        <div class="kpi-label">${c.label}</div>
        <div class="kpi-value">${c.val}</div>
        <div class="kpi-sub">${c.sub}</div>
      </div>`
    )
    .join("");

  // 2. Populate Dashboard Filters
  const whSelect = document.getElementById("filter-warehouse");
  const catSelect = document.getElementById("filter-category");
  DATA.warehouses.forEach((w) => {
    const opt = document.createElement("option");
    opt.value = w.Warehouse_ID;
    opt.textContent = `${w.Warehouse_Name} (${w.Warehouse_ID})`;
    whSelect.appendChild(opt);
  });
  DATA.categories.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.Category;
    opt.textContent = c.Category;
    catSelect.appendChild(opt);
  });

  function updateFilteredBar() {
    const whVal = whSelect.value;
    const catVal = catSelect.value;
    const rows = DATA.wc_matrix.filter(
      (r) => (whVal === "ALL" || r.Warehouse_ID === whVal) && (catVal === "ALL" || r.Category === catVal)
    );
    const agg = rows.reduce(
      (acc, r) => {
        acc.positions += r.Positions;
        acc.units += r.Units;
        acc.invVal += r.Inventory_Value;
        acc.stockouts += r.Stockouts;
        acc.reorderCost += r.Reorder_Cost;
        acc.slowVal += r.Slow_Value;
        acc.poSpend += r.PO_Spend;
        acc.pendingVal += r.Pending_Value;
        return acc;
      },
      { positions: 0, units: 0, invVal: 0, stockouts: 0, reorderCost: 0, slowVal: 0, poSpend: 0, pendingVal: 0 }
    );
    const soRate = agg.positions > 0 ? (100 * agg.stockouts) / agg.positions : 0;

    const cards = [
      { label: "Filtered Inventory Value", val: fmtUSD(agg.invVal), sub: `${fmtInt(agg.units)} units` },
      { label: "Filtered Stockout Rate", val: fmtPct(soRate), sub: `${fmtInt(agg.stockouts)} of ${fmtInt(agg.positions)} positions` },
      { label: "Filtered PO Spend", val: fmtUSD(agg.poSpend), sub: `Pending: ${fmtUSD(agg.pendingVal)}` },
      { label: "Replenishment Needed", val: fmtUSD(agg.reorderCost), sub: "Dynamic ROP target cost" },
      { label: "Slow-Moving Capital", val: fmtUSD(agg.slowVal), sub: ">90 days since last movement" },
    ];
    document.getElementById("filtered-kpi-bar").innerHTML = cards
      .map(
        (c) => `
        <div class="kpi-card">
          <div class="kpi-label">${c.label}</div>
          <div class="kpi-value" style="font-size:1.3rem">${c.val}</div>
          <div class="kpi-sub">${c.sub}</div>
        </div>`
      )
      .join("");

    renderCharts(whVal, catVal);
  }

  const baseLayout = (title) => ({
    title: { text: title, font: { size: 14, color: COLORS.navy, family: "Segoe UI" } },
    margin: { l: 55, r: 24, t: 44, b: 54 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    font: { family: "Segoe UI", size: 11, color: "#1e293b" },
  });

  function renderCharts(whFilter, catFilter) {
    // Page 1: Executive Overview
    const mp = DATA.monthly_procurement;
    const mi = DATA.monthly_inventory;
    Plotly.react(
      "chart-exec-monthly",
      [
        {
          x: mp.map((d) => d.Year_Month),
          y: mp.map((d) => d.PO_Spend),
          type: "bar",
          name: "Monthly PO Spend",
          marker: { color: COLORS.blue },
        },
        {
          x: mi.map((d) => d.YearMonth),
          y: mi.map((d) => d.Ending_Value),
          type: "scatter",
          mode: "lines+markers",
          name: "Month-End Inventory Value",
          line: { color: COLORS.teal, width: 2.5 },
        },
      ],
      {
        ...baseLayout("Monthly PO Spend vs. Inventory Valuation ($)"),
        legend: { orientation: "h", y: -0.22 },
      },
      { responsive: true }
    );

    const catAgg = {};
    DATA.wc_matrix
      .filter((r) => whFilter === "ALL" || r.Warehouse_ID === whFilter)
      .forEach((r) => {
        catAgg[r.Category] = (catAgg[r.Category] || 0) + r.Inventory_Value;
      });
    const catSorted = Object.entries(catAgg).sort((a, b) => a[1] - b[1]);
    Plotly.react(
      "chart-exec-category",
      [
        {
          y: catSorted.map((x) => x[0]),
          x: catSorted.map((x) => x[1]),
          type: "bar",
          orientation: "h",
          marker: { color: COLORS.navy },
        },
      ],
      { ...baseLayout("Inventory Value by Category ($)"), margin: { l: 145, r: 24, t: 44, b: 44 } },
      { responsive: true }
    );

    const whAgg = {};
    DATA.wc_matrix
      .filter((r) => catFilter === "ALL" || r.Category === catFilter)
      .forEach((r) => {
        if (!whAgg[r.Warehouse_Name]) whAgg[r.Warehouse_Name] = { units: 0, stockouts: 0 };
        whAgg[r.Warehouse_Name].units += r.Units;
        whAgg[r.Warehouse_Name].stockouts += r.Stockouts;
      });
    const whNames = Object.keys(whAgg);
    Plotly.react(
      "chart-exec-warehouse",
      [
        {
          x: whNames,
          y: whNames.map((n) => whAgg[n].units),
          type: "bar",
          name: "Available Units",
          marker: { color: COLORS.teal },
        },
        {
          x: whNames,
          y: whNames.map((n) => whAgg[n].stockouts),
          type: "bar",
          name: "Stockout SKUs",
          yaxis: "y2",
          marker: { color: COLORS.red },
        },
      ],
      {
        ...baseLayout("Warehouse Units vs. Stockout Positions"),
        barmode: "group",
        yaxis: { title: "Units" },
        yaxis2: { title: "Stockouts", overlaying: "y", side: "right" },
        legend: { orientation: "h", y: -0.28 },
      },
      { responsive: true }
    );

    const sups = [...DATA.suppliers].sort((a, b) => a.OTIF_Pct - b.OTIF_Pct);
    Plotly.react(
      "chart-exec-supplier",
      [
        {
          y: sups.map((s) => s.Supplier_Name),
          x: sups.map((s) => s.OTIF_Pct),
          type: "bar",
          orientation: "h",
          marker: { color: sups.map((s) => (s.OTIF_Pct < 50 ? COLORS.red : s.OTIF_Pct < 78 ? COLORS.blue : COLORS.teal)) },
        },
      ],
      {
        ...baseLayout("Supplier OTIF % Ranking (Benchmark 80%)"),
        margin: { l: 175, r: 24, t: 44, b: 44 },
        shapes: [{ type: "line", x0: 80, x1: 80, y0: -0.5, y1: sups.length - 0.5, line: { color: COLORS.navy, dash: "dash", width: 1.5 } }],
      },
      { responsive: true }
    );

    // Page 2: Inventory & Ageing
    const ageOrder = ["0-30 Days", "31-60 Days", "61-90 Days", "91-180 Days", "180+ Days"];
    const ageMap = Object.fromEntries(DATA.stock_ageing.map((a) => [a.Ageing_Bucket, a]));
    Plotly.react(
      "chart-inv-ageing",
      [
        {
          x: ageOrder,
          y: ageOrder.map((b) => (ageMap[b] ? ageMap[b].Inventory_Value : 0)),
          type: "bar",
          marker: { color: [COLORS.teal, COLORS.blue, "#60a5fa", COLORS.amber, COLORS.red] },
        },
      ],
      baseLayout("Stock Ageing Valuation Buckets ($)"),
      { responsive: true }
    );

    Plotly.react(
      "chart-inv-turnover",
      [
        {
          x: DATA.categories.map((c) => c.Category),
          y: DATA.categories.map((c) => c.Turnover),
          type: "bar",
          name: "Turnover (x)",
          marker: { color: COLORS.navy },
        },
        {
          x: DATA.categories.map((c) => c.Category),
          y: DATA.categories.map((c) => c.DOH),
          type: "scatter",
          mode: "lines+markers",
          yaxis: "y2",
          name: "Days on Hand",
          line: { color: COLORS.amber, width: 2.5 },
        },
      ],
      {
        ...baseLayout("Inventory Turnover Ratio vs. Days on Hand by Category"),
        yaxis: { title: "Turnover (x)" },
        yaxis2: { title: "Days on Hand", overlaying: "y", side: "right" },
        legend: { orientation: "h", y: -0.28 },
      },
      { responsive: true }
    );

    // Page 3: Procurement Trends
    Plotly.react(
      "chart-proc-trend",
      [
        {
          x: mp.map((d) => d.Year_Month),
          y: mp.map((d) => d.Ordered_Qty),
          type: "bar",
          name: "Ordered Qty",
          marker: { color: COLORS.navy },
        },
        {
          x: mp.map((d) => d.Year_Month),
          y: mp.map((d) => d.Received_Qty),
          type: "bar",
          name: "Received Qty",
          marker: { color: COLORS.teal },
        },
      ],
      {
        ...baseLayout("Monthly Ordered vs. Received Quantities"),
        barmode: "group",
        legend: { orientation: "h", y: -0.22 },
      },
      { responsive: true }
    );

    const catSpend = [...DATA.categories].sort((a, b) => a.PO_Spend - b.PO_Spend);
    Plotly.react(
      "chart-proc-catspend",
      [
        {
          y: catSpend.map((c) => c.Category),
          x: catSpend.map((c) => c.PO_Spend),
          type: "bar",
          orientation: "h",
          marker: { color: COLORS.blue },
        },
      ],
      { ...baseLayout("Annual Procurement Spend by Category ($)"), margin: { l: 145, r: 24, t: 44, b: 44 } },
      { responsive: true }
    );

    // Page 4: Reconciliation
    const rec = [...DATA.reconciliation_summary].sort((a, b) => a.PO_Count - b.PO_Count);
    Plotly.react(
      "chart-recon-status",
      [
        {
          y: rec.map((r) => r.Reconciliation_Status),
          x: rec.map((r) => r.PO_Count),
          type: "bar",
          orientation: "h",
          marker: {
            color: rec.map((r) =>
              r.Reconciliation_Status.includes("Clean")
                ? COLORS.teal
                : r.Reconciliation_Status.includes("Overdue")
                ? COLORS.red
                : r.Reconciliation_Status.includes("Cancelled")
                ? COLORS.slate
                : COLORS.amber
            ),
          },
        },
      ],
      { ...baseLayout("PO–GRN Reconciliation Outcomes (PO Count)"), margin: { l: 205, r: 24, t: 44, b: 44 } },
      { responsive: true }
    );

    const dels = [...DATA.supplier_delays].sort((a, b) => b.Total_Delay_Days - a.Total_Delay_Days).slice(0, 10).reverse();
    Plotly.react(
      "chart-recon-delays",
      [
        {
          y: dels.map((d) => d.Supplier_Name),
          x: dels.map((d) => d.Total_Delay_Days),
          type: "bar",
          orientation: "h",
          marker: { color: COLORS.red },
        },
      ],
      { ...baseLayout("Top 10 Contributors to Cumulative Delivery Delay Days"), margin: { l: 175, r: 24, t: 44, b: 44 } },
      { responsive: true }
    );

    // Page 5: Supplier Performance Matrix
    Plotly.react(
      "chart-sup-matrix",
      [
        {
          x: DATA.suppliers.map((s) => s.Total_PO_Value),
          y: DATA.suppliers.map((s) => s.OTIF_Pct),
          text: DATA.suppliers.map((s) => `${s.Supplier_Name}<br>OTIF: ${s.OTIF_Pct}%<br>Rejection: ${s.Rejection_Rate_Pct}%`),
          mode: "markers+text",
          textposition: "top center",
          textfont: { size: 9.5 },
          marker: {
            size: DATA.suppliers.map((s) => Math.max(12, s.Rejection_Rate_Pct * 14)),
            color: DATA.suppliers.map((s) => (s.OTIF_Pct < 50 ? COLORS.red : s.OTIF_Pct < 78 ? COLORS.amber : COLORS.teal)),
            opacity: 0.85,
          },
        },
      ],
      {
        ...baseLayout("Supplier Risk Matrix: OTIF % vs. Spend (Size = Rejection %)"),
        xaxis: { title: "Total PO Spend ($)" },
        yaxis: { title: "OTIF %", range: [10, 102] },
      },
      { responsive: true }
    );

    Plotly.react(
      "chart-sup-rej",
      [
        {
          y: sups.map((s) => s.Supplier_Name),
          x: sups.map((s) => s.Rejection_Rate_Pct),
          type: "bar",
          orientation: "h",
          marker: { color: sups.map((s) => (s.Rejection_Rate_Pct > 1.0 ? COLORS.red : COLORS.blue)) },
        },
      ],
      { ...baseLayout("Supplier Quality Rejection Rate (%)"), margin: { l: 175, r: 24, t: 44, b: 44 } },
      { responsive: true }
    );
  }

  // 3. Render Drilldown Tables
  document.getElementById("table-reorder-alerts").innerHTML = `
    <table class="data-table">
      <thead><tr>
        <th>Product</th><th>Category</th><th>Warehouse</th><th>Available</th>
        <th>Pending PO</th><th>ROP</th><th>Lead Time</th><th>Suggested Qty</th><th>Est. Cost</th><th>Status</th>
      </tr></thead>
      <tbody>
        ${DATA.top_reorder_alerts
          .slice(0, 12)
          .map(
            (r) => `<tr>
            <td><strong>${r.Product_ID}</strong> &bull; ${r.Product_Name}</td>
            <td>${r.Category}</td>
            <td>${r.Warehouse_ID} (${r.Warehouse_Name})</td>
            <td>${fmtInt(r.Available_Stock)}</td>
            <td>${fmtInt(r.Pending_PO_Qty)}</td>
            <td>${fmtInt(r.Reorder_Point)}</td>
            <td>${r.Lead_Time_Days}d</td>
            <td><strong>${fmtInt(r.Suggested_Reorder_Qty)}</strong></td>
            <td>${fmtUSD2(r.Estimated_Reorder_Cost)}</td>
            <td><span class="badge ${r.Stock_Status === "Stockout" ? "badge-red" : "badge-amber"}">${r.Stock_Status}</span></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;

  document.getElementById("table-recon-exceptions").innerHTML = `
    <table class="data-table">
      <thead><tr>
        <th>PO ID</th><th>Supplier</th><th>Product</th><th>WH</th><th>GRNs</th>
        <th>Ordered</th><th>Received</th><th>Rejected</th><th>Pending</th><th>Value Var ($)</th><th>Delay (d)</th><th>Status</th>
      </tr></thead>
      <tbody>
        ${DATA.top_exceptions
          .slice(0, 12)
          .map(
            (e) => `<tr>
            <td><strong>${e.PO_ID}</strong></td>
            <td>${e.Supplier_Name}</td>
            <td>${e.Product_Name}</td>
            <td>${e.Warehouse_ID}</td>
            <td>${e.GRN_Count}</td>
            <td>${fmtInt(e.Ordered_Quantity)}</td>
            <td>${fmtInt(e.Total_Received_Qty)}</td>
            <td>${fmtInt(e.Total_Rejected_Qty)}</td>
            <td>${fmtInt(e.Pending_Qty)}</td>
            <td>${fmtUSD2(e.Value_Variance)}</td>
            <td>${e.Delivery_Delay_Days == null ? "-" : e.Delivery_Delay_Days}</td>
            <td><span class="badge ${e.Reconciliation_Status.includes("Overdue") ? "badge-red" : "badge-amber"}">${e.Reconciliation_Status}</span></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;

  document.getElementById("table-supplier-scorecard").innerHTML = `
    <table class="data-table">
      <thead><tr>
        <th>Rank</th><th>Supplier</th><th>Category</th><th>Status</th>
        <th>Evaluated POs</th><th>Total Spend</th><th>On-Time %</th><th>In-Full %</th><th>OTIF %</th><th>Avg Delay (Late)</th><th>Rejection %</th>
      </tr></thead>
      <tbody>
        ${DATA.suppliers
          .map(
            (s) => `<tr>
            <td><strong>#${s.Supplier_Rank}</strong></td>
            <td>${s.Supplier_Name} (${s.Supplier_ID})</td>
            <td>${s.Supplier_Category}</td>
            <td><span class="badge ${s.Contract_Status === "Active" ? "badge-green" : "badge-red"}">${s.Contract_Status}</span></td>
            <td>${fmtInt(s.Evaluated_POs)}</td>
            <td>${fmtUSD(s.Total_PO_Value)}</td>
            <td>${fmtPct(s.On_Time_Pct)}</td>
            <td>${fmtPct(s.In_Full_Pct)}</td>
            <td><strong>${fmtPct(s.OTIF_Pct)}</strong></td>
            <td>${Number(s.Avg_Delay_Days_When_Late).toFixed(2)} d</td>
            <td>${fmtPct(s.Rejection_Rate_Pct)}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;

  // 4. Analytical Findings Cards
  const findings = [
    {
      title: "Eastern Warehouse Shortage & Capacity Crisis (WH-03 & WH-04)",
      body: "Southeast Logistics Center (WH-03: 25.87% stockout rate, 113.77% utilization) and Northeast Regional Depot (WH-04: 21.68% stockout rate, 120.55% utilization) hold 52.4% of all network stockouts and require $2.73M of the $4.84M replenishment budget.",
    },
    {
      title: "4 Tier-3 Vendors Drive 81.2% of Delivery Delays",
      body: "GlobalBulk Hardware (20.0% OTIF, 2,444 delay days), Eastern Seal & Valve (26.7% OTIF, 1,813 days), Horizon Electronics (25.4% OTIF, 1,631 days), and Delta Freight (27.8% OTIF, 1,516 days) account for 7,404 of 9,123 late delay days and 64.8% of quality rejections.",
    },
    {
      title: "$2.37M Locked in Slow-Moving Inventory (>90 Days Idle)",
      body: "204 SKU-warehouse positions show zero movement in over 90 days, including 179 positions ($1.58M) aged 180+ days. Industrial Hardware exhibits the slowest category turnover (2.65x, 137.7 DOH), while Power Tools & MRO holds the largest stagnant dollar balance ($663K).",
    },
    {
      title: "$9.85M Unreceived Procurement & Multi-GRN Exception Control",
      body: "713 Purchase Orders involved split multi-GRN deliveries. Pre-aggregating GRNs to PO grain isolated 487 partial receipts ($6.01M open variance), 65 overdue open POs ($1.59M), 136 over-deliveries (+$517K), and 7,629 dock-rejected units.",
    },
  ];
  document.getElementById("findings-grid").innerHTML = findings
    .map((f) => `<article class="card"><h3>${f.title}</h3><p>${f.body}</p></article>`)
    .join("");

  // 5. Data Quality Audit Table
  document.getElementById("table-dq-log").innerHTML = `
    <table class="data-table">
      <thead><tr>
        <th>Table</th><th>Defect Category</th><th>Issue Description</th><th>Rows</th><th>Sample IDs</th><th>Remediation Applied</th><th>Status</th>
      </tr></thead>
      <tbody>
        ${DATA.data_quality_log
          .map(
            (d) => `<tr>
            <td><strong>${d.Table_Name}</strong></td>
            <td>${d.Check_Category}</td>
            <td>${d.Issue_Description}</td>
            <td>${d.Affected_Rows}</td>
            <td><code>${d.Sample_Record_IDs}</code></td>
            <td>${d.Remediation_Action}</td>
            <td><span class="badge badge-green">${d.Resolution_Status}</span></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;

  // 6. Tab Switching & Filter Listeners
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
      window.dispatchEvent(new Event("resize"));
    });
  });

  whSelect.addEventListener("change", updateFilteredBar);
  catSelect.addEventListener("change", updateFilteredBar);
  updateFilteredBar();
})();
