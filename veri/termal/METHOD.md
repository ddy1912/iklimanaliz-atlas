# IklimAnaliz thermal product, method v1.0 (frozen)

Hourly Universal Thermal Climate Index (UTCI) and mean radiant temperature (MRT) at 0.1° for the 10 617 land cells of the
IklimAnaliz domain (35.5–42.5 °N, 25–45 °E), with daily thermal products and a web package. Code: `ia/thermal/prod/`,
workflow `.github/workflows/iklimanaliz-thermal.yml`. Background and the pilot that led to these decisions:
[`PILOT_2025-07.md`](PILOT_2025-07.md). **All values are reanalysis grid-cell values, not station observations, and nothing here is
validated against measurements** (only against the ERA5-HEAT product, see §8).

## 1. Method (variant H4, frozen)

| quantity | source |
|---|---|
| air temperature Ta | ERA5-Land `t2m` (0.1°) |
| dew point Td | ERA5-Land `d2m` |
| wind | ERA5-Land `sqrt(u10² + v10²)`, 10 m (as in ERA5-HEAT) |
| reflected shortwave | ERA5-Land `ssrd − ssr`, de-accumulated to W m⁻² |
| incoming shortwave `ssrd`, direct shortwave `fdir` | ERA5 single levels, bilinearly interpolated 0.25° → 0.1° |
| incoming longwave `strd`, upward longwave `strd − str` | ERA5 single levels, bilinearly interpolated 0.25° → 0.1° |

Reason for the choice (pilot §4.3): ERA5-Land `str` behaves as if delayed by about one hour relative to ERA5 (and to Land's own
`strd`/`ssrd`), which would put a ±2 K diurnal artefact into MRT; H1 (Land upward longwave) is therefore not produced. H1–H3 differ
by < 0.01 K, H4 is within the pilot's ERA5-only floor. The Land albedo (reflected shortwave), Ta, Td and wind keep the 0.1° information.

* Radiation fluxes are in W m⁻² (ERA5 accumulations / 3600, hour ending at the time stamp). ERA5-Land accumulations restart at 00 UTC
  (the 00 UTC step holds the previous day's 24 h total); the flux of the hour ending at t is `acc(t) − acc(t−1h)`, and `acc(01 UTC)` for the first
  hour of the day. The 00 UTC hour of the first day of a month needs the 23 UTC step of the previous month's file, which is read from the archive
  (so every month has all 24·days hours). Negative de-accumulated values are set to 0.
* MRT: `thermofeel.calculate_mean_radiant_temperature` (ECMWF thermofeel **2.3.0**, ≥ 2.2 required because of the fixed UTCI polynomial term),
  with `cos(solar zenith)` averaged over the accumulation hour [t−1 h, t] (earthkit-meteo `cos_solar_zenith_angle_integrated`, 3-point Gauss,
  negatives clipped) and direct beam on a plane normal to the sun `dsrp = fdir / cossza` where `cossza > 0.01` (**0.01**, not thermofeel's default 0.1,
  which biases MRT by −2 K at sunrise/sunset relative to ERA5-HEAT), otherwise `fdir`.
* UTCI: `thermofeel.calculate_utci(Ta, wind, MRT, Td)` with wind **clipped to [0.5, 17] m s⁻¹** before the call.
* Flags (uint8 per cell-hour): bit0 = 10 m wind < 0.5 m s⁻¹ (clipped up); bit1 = wind > 17 m s⁻¹ (clipped down); bit2 = another UTCI validity limit
  violated: Ta outside −50…50 °C, MRT − Ta outside −30…+70 K, or vapour pressure > 50 hPa. In bit2 cases UTCI and MRT are still computed and stored.
  255 = no data (sea, or a missing input).
* Time: hourly stamps in UTC. Türkiye local time = UTC+3 (fixed). Radiation terms belong to the hour ending at the stamp, Ta/Td/wind are instantaneous values at the stamp.

## 2. Inputs and storage (Drive `İklimAnaliz/…`)

* ERA5 single levels (`reanalysis-era5-single-levels`: `ssrd, fdir, strd, str`, area [42.5, 25, 35.5, 45], one request per month):
  `Termal/girdi/era5/era5sl_rad_YYYY_MM.nc` (partial month `…_01-DD.nc`). Normalised copy of the CDS file: float32, canonical 29 × 81 grid, J m⁻² accumulations,
  time axis hours since 1970 UTC. Requests are submitted asynchronously (state in `Termal/girdi/state/requests_<run>.json`) and collected by a later run.
* ERA5-Land 2026 (`d2m, u10, v10, ssrd, ssr`; one multi-variable request per month, split into one file per variable with the structure of the
  existing archive files): in the existing archive folders as `<var>_2026_MM.nc`, December 2026 as `<var>_2026_12_01-14.nc` (naming of `ia/sync.py`).
  `t2m` is the existing archive. All uploads are immutable (never overwritten or deleted).
* Data end: 2026-12-14 (ERA5-Land, ERA5 and the t2m archive all end on that day). ERA5/ERA5-Land values of the most recent months are preliminary (ERA5T, `expver`) and can be revised
  by ECMWF; the stored snapshots are not updated.
* Hourly output: `Termal/saatlik/UTCI_YYYY_MM.nc` (`…_01-DD.nc` for a partial month): dims (time, latitude 71, longitude 201), `utci` int16
  (scale_factor 0.01, °C), `mrt` int16 (scale_factor 0.01, add_offset 273.15, K; the offset is needed because 0.01 K steps would overflow int16), `flag` uint8, `tr_mask`;
  fill −32768 / 255 on sea cells; CF-1.8 metadata, global attribute `method_version = "1.0"` and the number of valid cell-hours and flagged cell-hours per bit.
* Daily output: `Termal/gunluk/UTCI_daily_YYYY.nc` (incomplete year: `UTCI_daily_2026_thru_MMDD.nc`).

## 3. Daily products (Türkiye local day, UTC+3)

Computed from the stored int16 hourly values (comparisons with the stored 0.01 °C values; class boundaries lower-inclusive).
Day = 24 stamps 00…23 local (21 UTC of the previous date … 20 UTC); daytime = local 09…18 (10 stamps); night = local 21 of the day … 05 of the next day (9 stamps),
the same windows as the HDWN index of the indices package.

| variable | meaning |
|---|---|
| `utci_max, utci_min, utci_mean` | daily extremes and mean of the 24 stamps |
| `hrs_xcold … hrs_xheat` (10 classes) | hours in each UTCI stress class (exclusive): extreme cold < −40, very strong cold [−40, −27), strong cold [−27, −13), moderate cold [−13, 0), slight cold [0, 9), no stress [9, 26), moderate heat [26, 32), strong heat [32, 38), very strong heat [38, 46), extreme heat ≥ 46 °C |
| `run32_max` | longest run of consecutive hours with UTCI ≥ 32 °C that **starts** on the day (can extend past midnight and across months) |
| `strong_hours_daytime` | number of daytime stamps ≥ 32 °C (0–10) |
| `night_cool_hours` | number of the 9 following-night stamps with UTCI < 26 °C |
| `unrelieved_night` | 1 = ≥ 1 daytime stamp ≥ 32 °C **and** `night_cool_hours` < 3; 0 = strong daytime heat and ≥ 3 cool hours; 2 = no daytime stamp ≥ 32 °C (not applicable); 255 = undefined |

None of these is the "thermal-pressure/TPI" of the project scientist; that definition will be implemented separately.
A day is complete if all 24 stamps exist. 2025-01-01 is missing in all products (its local hours 00–02 are 2024-12-31 21–23 UTC, before the first computed hour).
The last day of the series has an undefined following night (`night_cool_hours = 255`, `unrelieved_night` 255 unless no strong daytime hour) and its
`run32_max` is truncated at the end of the data.

## 4. Web package (`thermal-web` branch; same conventions as the indices web package)

`cells.bin` is byte-identical to the indices package (`IKC1`, uint32 N, uint8 iy[N], uint8 ix[N], uint8 turkiye_mask[N]; 10 617 land cells row-major from 42.5 °N / 25 °E, lat = 42.5 − 0.1·iy, lon = 25.0 + 0.1·ix).
Per index `<k>_monthly.bin` (int16 little-endian, shape [year 2025, 2026][month 1…12][cell]) and `<k>_annual.bin` ([year][cell]), value = int16 × scale, −32768 = missing; `meta.json` lists scales and labels.
Indices: `h32` hours ≥ 32 °C, `h38` hours ≥ 38 °C, `unrelieved_nights` (days), `dmax_mean` (mean daily maximum UTCI, monthly = every month, annual file = JJA mean), `run32_max` (hours).
A period value is missing unless ≥ 95 % of the days available in the period are complete; periods after the data end are missing, the period containing the end (December 2026, annual 2026) is partial and counts only the available days.

## 5. Validity / known limitations

* **ERA5-only reimplementation vs ERA5-HEAT** (pilot, July 2025, 0.25°): MRT bias +0.07 K / RMSE 1.03 K, UTCI +0.39 °C / 1.32 °C. The UTCI offset of about +0.4 °C persists even when ERA5-HEAT's own MRT is fed to the polynomial and is **unexplained**;
  probable causes are ERA5-HEAT's native-grid + nearest-neighbour processing and an unknown input difference. ERA5-HEAT is itself a model product, so this is not an accuracy statement.
* The hybrid 0.1° field adds information only through Ta, Td, wind and surface albedo; radiation is interpolated from 0.25° and carries no sub-cell cloud or shading structure.
* ERA5-Land 10 m wind < 0.5 m s⁻¹ occurs in about 4 % of land cell-hours; these are clipped to 0.5 and flagged (bit0).
* UTCI of cold, calm or very dry conditions near its validity limits is flagged rather than masked; analyses should decide whether to exclude flagged hours.
* No observation-based validation was performed.

## 6. Reproducibility

thermofeel 2.3.0, earthkit-meteo 1.4.x, numpy 2.x, netCDF4 1.7.5, Python 3.12. Unit tests: `ia/thermal/prod/tests` (de-accumulation across month boundaries, equality of the production
numerics with the pilot functions, flag/clipping logic, packing, daily products against a brute-force implementation).

## 7. Runtime and full-archive estimate (measured, GitHub standard runner ubuntu-latest, 2 vCPU)

Per month (hourly stage, runs 50694924825 and 50728056191, 22 months): compute (regridding, cos-zenith, MRT, UTCI, flags) **3–6 s**, packing/writing 0.5–1 s,
output 20 MB; the rest is Google Drive transfer: reading the 9 input files 20–350 s (median ≈ 180 s), upload 3–170 s; total per month 59–470 s, mean ≈ 215 s.
Daily stage for 2025–2026: computation 6 s, the job took 6.7 min, almost all of it downloading 24 hourly files.
Actions minutes used: probe/ingest runs 156 min (of which ≈ 125 min waiting for or storing CDS results), hourly 95 min (3 parallel shards), daily 7 min.

Estimate for 1950–2024 (900 months, same code): (a) GitHub runner: ≈ 3.7 min/month hourly stage (Drive-bound) ≈ 3 300 min, plus 900 ERA5 single-level requests
(≈ 1.2 min of runner time each to download/normalise/upload; CDS queue time is not billed with the asynchronous submit/collect scheme) ≈ 1 100 min, plus ≈ 40 min daily
(processed year by year because 75 years of hourly int16 data are ≈ 14 GB) → **≈ 4 400 runner minutes, about 2.2 × the 2 000 min monthly allowance**; storage ≈ 19 GB hourly + 1.2 GB daily on Drive.
(b) 16 GB home Windows PC: compute is ≈ 3–6 s/month on the 2-vCPU runner, i.e. ≈ 1–1.5 h in total; peak memory was not measured on the runner (the same arrays in a 2-year daily test used 2.2 GB, a month of hourly inputs ≈ 1 GB),
so 16 GB is enough. The time is set by transfers: ≈ 150 MB of ERA5-Land per month (≈ 135 GB) plus ERA5 from CDS; at 50 Mbit/s about 6 h, so ≈ 8–12 h overall (extrapolation, not measured on a PC).

## 8. Validation against the pilot (July 2025, production path)

Pilot protocol (aggregate to 0.25° over land points, 1 615 cells, 743 h 2025-07-01 01 UTC … 07-31 23 UTC) against ERA5-HEAT:

| | production v1.0 | pilot H4 |
|---|---|---|
| UTCI bias / RMSE (°C) | +0.404 / 1.343 | +0.41 / 1.34 |
| MRT bias / RMSE (K) | +0.247 / 1.200 | +0.25 / 1.20 |

(production clips wind to [0.5, 17] m/s and stores 0.01-unit integers; neither changes the numbers at this precision.) Flag shares over all 2025-01 … 2026-12-14 land cell-hours (181.7 million):
bit0 (wind < 0.5) 5.11 %, bit1 (wind > 17) 0.001 %, bit2 < 0.001 %. 18–40 cell-hours per month (≈ 4 × 10⁻⁶) have no value because an input is missing.

July 2025 sanity (local-day products, nearest cell): mean daily maximum UTCI / hours ≥ 32 °C: İzmir (38.4 N 27.2 E) 40.5 °C / 329 h; Kırşehir (39.1 N 34.2 E) 36.2 °C / 225 h;
Diyarbakır (37.9 N 40.2 E) 43.1 °C / 364 h; Antalya (36.9 N 30.6 E, nearest 0.1° cell) 38.5 °C / 346 h. Unrelieved nights in July 2025: 0, 0, 1, 1.
