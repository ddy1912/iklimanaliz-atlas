# IklimAnaliz — annual temperature indices, normals, anomalies and trends, 1950–2025

Code: `ia/indices/` in `ddy1912/tubitak-era5-drive` (core.py: indices, trend.py: trend tests, run.py: pipeline, tests/).
Workflow: `.github/workflows/iklimanaliz-indices.yml` (dispatch only).

## 1. Input data

* Source: ERA5-Land hourly 2 m temperature (Muñoz-Sabater et al. 2021, doi:10.24381/cds.e2161bac), 0.1° grid, 35.5–42.5 °N,
  25–45 °E (71 × 201 cells, 10 617 land cells, sea cells missing).
* Daily archive `Gunluk/t2m/T2m_daily_YYYY.nc` (built by `ia/backfill/daily_year.py`): daily Tmin, Tmax, Tmean (arithmetic mean of
  the 24 hourly values), DTR, stored as int16 with scale 0.01 °C. All indices use the **fixed UTC+3 local day** (variables `*_utc3`).
  A day is valid only if all 24 hourly values exist.
* The archive starts at 1950-01-01 01 UTC, so 1 January 1950 is missing. 1950 values are computed from 364 days (counts can be low by
  at most one day; extremes are unaffected unless the extreme fell on 1 January). A year (or season) with < 95 % valid days is set to missing.
* Every input file is verified against `MANIFEST.csv` (sha256) before use.
* Fixed-threshold counts compare the stored integer values (0.01 °C quantisation), e.g. TR: Tmin_stored > 20.00. A day whose true Tmin
  is 20.004 °C is stored as 20.00 and is not counted; this affects at most the days within ±0.005 °C of a threshold.

## 2. Cell identifiers and the Türkiye mask

Cells are the 10 617 land cells in row-major order (latitude from 42.5 °N southwards, longitude from 25.0 °E eastwards) — the same order as
`grid.csv` of the atlas. `lat = 42.5 − 0.1·iy`, `lon = 25.0 + 0.1·ix`. The Türkiye mask (7 958 cells: centre inside the Türkiye polygon of the
atlas `base.js`, lakes removed) is shipped as `tr_mask` in every netCDF file and as a flag in `web/cells.bin`. All indices are computed for all land
cells; trend FDR (see 6) uses the Türkiye-mask cells as the field. The values are **reanalysis grid-cell values, not station observations**.

## 3. Indices (annual, per cell)

| Group | Index | Definition |
|---|---|---|
| counts | TR | days with Tmin > 20 °C |
| | SU | days with Tmax > 25 °C |
| | TX30, TX35 | days with Tmax ≥ 30 °C / ≥ 35 °C |
| | FD | days with Tmin < 0 °C |
| | ID | days with Tmax < 0 °C |
| | HDWN | hot day (max of local 09–18 h ≥ 35 °C) followed by a warm night (all hours local 21 h … 05 h > 20 °C); counted under the date of the hot day, undefined (255) days not counted |
| extremes | TXx, TXn, TNx, TNn | annual max/min of daily Tmax / Tmin |
| means | TMEAN, TXMEAN, TNMEAN, DTR | annual means of daily Tmean, Tmax, Tmin, (Tmax − Tmin) |
| percentile | TX90p, TN90p, TX10p, TN10p | % of valid days with Tmax/Tmin above the calendar-day 90th / below the 10th percentile |
| | WSDI, CSDI | days in spells of ≥ 6 consecutive days with Tmax > 90th percentile / Tmin < 10th percentile (within the calendar year) |
| degreedays | HDD | Σ(18 − Tm) over days with Tm ≤ 15 °C (Eurostat definition; Tm = daily mean of 24 hourly values) |
| | CDD | Σ(Tm − 21) over days with Tm ≥ 24 °C (Eurostat definition) |
| seasonal | JJA_/DJF_ TXMEAN, TNMEAN, TMEAN | mean over all days of June–August / December–February; **DJF is assigned to the year of January** (DJF 2025 = Dec 2024 – Feb 2025); DJF 1950 is missing (December 1949 does not exist) |

Note: ETCCDI defines TXx etc. on the calendar year; HDD/CDD here use the daily mean of 24 hourly values (not (Tmax+Tmin)/2), which is a
documented departure from station practice.

## 4. Percentile indices (Zhang et al. 2005, 2011)

* Base period 1961–1990 (ETCCDI convention). Thresholds: for each calendar day (month–day bin) the 90th and 10th percentile of the
  30 years × 5-day window (centre day ± 2 days, taken from the continuous daily series, so windows at year edges use the neighbouring year)
  = 150 values; quantile definition Hyndman & Fan type 8 (numpy `method='median_unbiased'`, xclim `percentile_doy` default).
* Leap years: bins are month–day (366 bins). 29 February has its own bin built from the 7 leap years in the base period (35 values);
  in non-leap years 1 March uses the 1 March bin. (xclim pools by day-of-year, which differs only in leap years after 28 February.)
* **Bootstrap: yes.** For every year inside 1961–1990 the Zhang et al. (2005) procedure is applied: the year is removed from the base sample and
  replaced in turn by a copy of each of the other 29 base years (29 thresholds sets); the exceedance rate (and the spell index) of the year is
  the mean over the 29 replicates. Years outside the base period use the plain thresholds. 29 February is not bootstrapped (35 values only)
  and uses the plain threshold. Implementation: own numpy code (order-statistic selection from the merged sorted sample, O(1) per replicate),
  8 s per 500 cells and variable on one core; the whole domain takes a few minutes.
* **Verification against xclim 1.0.1** (`tests/xclim_check.py`, synthetic 76-year AR(1) series on a noleap calendar so that both use identical
  bins; 3 cells): without bootstrap TX90p, WSDI, CSDI are identical in all 228 cell-years and TX10p differs by 1 day in one cell-year
  (floating-point tie at the threshold); with bootstrap the out-of-base years are identical, in-base years differ by at most 0.8 days per year
  (mean 0.007 days for TX90p, 0.016 for TX10p) and spell indices are identical. The remaining difference arises because xclim resamples
  the daily series (so the 5-day windows straddling a year boundary are taken from the replacement year) while this code resamples the
  per-day 5-value window blocks. `tests/test_indices.py` additionally checks the implementation against an explicit brute-force Zhang bootstrap.
* Consequence of the bootstrap: in-base-year values are not discontinuous with the out-of-base years (the usual bias of using the plain
  thresholds in the base period is removed). Without it the in-base mean would be exactly 10 %.

## 5. Normals and anomalies

* Normal = arithmetic mean of the annual index over **1991–2020** (WMO standard normal), per cell; missing if any of the 30 years is missing.
* Anomaly = annual value − normal (`*_anom` variables in the netCDF files). For the percentile indices (computed against the 1961–1990 base)
  this is the deviation from the 1991–2020 mean of the same index.

## 6. Trends and field significance

* Slope: Theil–Sen estimator (median of all pairwise slopes), reported per decade, for **1950–2025** and **1981–2025**. Years that are missing
  for (nearly) all cells are dropped (DJF indices 1950–2025 use 1951–2025).
* Significance: **Hamed & Rao (1998) modified Mann–Kendall test**, two-sided (vectorised re-implementation of
  `pymannkendall.hamed_rao_modification_test`, agreement to 1e-9 in `tests/`). Chosen over trend-free pre-whitening (Yue et al. 2002) because
  it leaves the series untouched, keeps tie/zero-inflated count series (TR, FD, ID, TX35, HDWN) well defined, and corrects the variance of S
  for all significant lags of the detrended-rank autocorrelation. Lags with |r| inside the 5 % band are ignored; if the correction factor is
  ≤ 0 (extreme negative autocorrelation) no correction is applied.
  Series with no variation (e.g. ID in southern cells: all zeros) get slope 0, p = 1 and are **not tested** in the FDR family.
* Field significance: Benjamini–Hochberg false-discovery-rate control with α_FDR = 0.10 (Wilks 2016, who shows that α_FDR = 2α_global is
  appropriate for spatially correlated fields), separately for each index and period, over the Türkiye-mask cells with a testable series.
  `fdr = 1` means the cell's local test is rejected at the critical p of that family; cells outside the mask use the same critical p.
  Stored as slope, p, and `fdr` (1 / 0 / 255 = not tested).

## 7. Files

* Drive `İklimAnaliz/Indisler/`: `indices_<group>_1950-2025.nc` (variables `IDX`, `IDX_anom`: dims year × latitude × longitude, int16 with `scale_factor`),
  `normals_1991-2020.nc`, `trends_1950-2025.nc`, `trends_1981-2025.nc`, `METHODS.md`, `SANITY.md`, and `web/` (binary package for the atlas, layout in `web/meta.json`).
* Web package: `cells.bin` (cell index → iy, ix, Türkiye flag), per index `IDX.bin` (int16 LE, year-major × cell, scale in `meta.json`,
  −32768 = missing), `IDX_normal.bin`, `IDX_trend.bin` (slope per decade int16, p uint8 = p·254 with 255 = undefined, fdr uint8, for both periods).

## 8. Known limitations

* ERA5-Land is a reanalysis; before ~1979 (pre-satellite era) the forcing ERA5 has larger uncertainty and inhomogeneities (observing-system
  changes) that can contribute spurious trends or steps in 1950–2025 trends; the 1981–2025 trends are the more reliable ones. Cells are
  0.1° grid values with elevation smoothed to the model grid (mountain cells differ from station values; no bias correction is applied).
* The daily files carry 0.01 °C quantisation (see 1). 2025 is complete (365 days); 2026 is not included.
* Percentile indices, HDD/CDD and DTR use the UTC+3 local day with Tmin/Tmax from hourly values, which underestimate the true daily
  extremes of station thermometers by a few tenths of a degree on average.
* Spatial dependence between neighbouring cells is not removed; FDR with α = 0.10 controls the expected false discovery proportion under
  the typical dependence of climate fields but is not a guarantee.
* Trend p-values assume a monotonic trend with serial correlation captured by the Hamed–Rao correction; no step changes are tested.
