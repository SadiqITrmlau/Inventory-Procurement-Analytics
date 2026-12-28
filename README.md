# Inventory & Procurement Analytics

An end-to-end analytics project combining real-world Olist e-commerce data with simulated inventory and procurement operations.

## Tech Stack

| Technology | Purpose |
|---|---|
| Python, Pandas, NumPy | ETL and data analysis |
| SQL, SQLite | Data storage and reconciliation |
| Advanced Excel, OpenPyXL | Automated MIS reporting |
| Power BI, DAX | Data modeling and KPI reporting |
| Power Query | Data transformation |
| HTML, CSS, JavaScript, Plotly | Interactive reporting |

## Key Features

- Inventory valuation and replenishment analysis
- Purchase order and goods receipt reconciliation
- Supplier performance monitoring
- Sales and delivery analytics
- Automated data validation
- Excel MIS workbook and Power BI build guides

## Dataset

[Olist Brazilian E-Commerce Dataset](https://www.kaggle.com/olistbr/brazilian-ecommerce)

- 99,441 orders
- 112,650 order items
- 32,951 products
- 3,095 sellers

Inventory, warehouses, costs and procurement records are simulated.

## Architecture

```text
Olist CSVs → Python ETL → SQLite → SQL Analytics
                              → CSV / HTML Reports
                              → Excel / Power BI
```

Excel and Power BI assets currently use the original synthetic workflow.

## Run Locally

```bash
git clone https://github.com/SadiqITrmlau/Inventory-Procurement-Analytics.git
cd Inventory-Procurement-Analytics
python -m pip install -r requirements.txt
```

Download the Olist CSVs into `kaggle data/`, then run

```bash
python python/build_olist_hybrid.py
```

Open `data/olist_hybrid/report.html` to view the report.

For the original Excel and dashboard workflow

```bash
python python/main.py
```

## Project Structure

```text
python/       # ETL and automation
sql/          # Analytical queries
data/         # Processed datasets and outputs
excel/        # Excel MIS workbook
powerbi/      # DAX and model guides
dashboard/    # Interactive web dashboard
docs/         # Documentation
reports/      # Business insights
```

## Validation

The hybrid pipeline passes five inventory and receipt consistency checks.

## Author

**Sadiq Khan**  
Data Analyst | Advanced Excel | Power BI | SQL | Python

[LinkedIn](https://www.linkedin.com/in/sadiq-khan-it/) · [GitHub](https://github.com/SadiqITrmlau)
