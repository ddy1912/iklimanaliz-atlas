# IklimAnaliz — precipitation: daily archive, annual indices, normals, anomalies and trends, 1950–2025

Code: `ia/precip/` in `ddy1912/tubitak-era5-drive` (`daily_tp.py` hourly→daily, `pdrive.py` Drive I/O, `pindex.py` indices,
`passemble.py` normals/trends/web package, `tests/`). Workflow: `.github/workflows/iklimanaliz-precip.yml` (dispatch only).
Trend machinery (Hamed–Rao MK, Theil–Sen, Benjamini–Hochberg) is imported unchanged from `ia/indices/trend.py`.

## 1. Input data and the accumulation convention

* Source: ERA5-Land hourly total precipitation `tp` (m of water equivalent, float32; Muñoz-Sabater et al. 2021, doi:10.24381/cds.e2161bac),
  monthly files `tp_YYYY_MM.nc` (912 files, 1950-01 … 2025-12; there is no `tp_2026_01.nc`). Same 71 × 201 grid and the same 10 617 land cells as
  the temperature archive (sea cells are NaN in all hours).
* **Convention (checked on the real files 1950-01, 1950-02, 2025-06, 2025-12):** `tp` is accumulated from 00 UTC of each day. The stamp at 01…23 UTC
  holds the accumulation 00 UTC → stamp of the *current* day, and the stamp **00 UTC of day D+1 holds the full 24 h total of day D**. Evidence: the
  stored value falls back at 01 UTC in 94–96 % of the cells and almost never at 00 UTC (≤ 3 %, packing noise); the domain-mean stored value rises
  monotonically from 01 to 23 UTC and is highest at 00 UTC.
* **De-accumulation:** hourly amount whose interval *ends* at stamp s: `amt(s) = acc(s) − acc(s−1)` for every hour except 01 UTC where `amt = acc(s)`
  (the 00 UTC stamp therefore uses acc(23 UTC) of the previous day). ×1000 → mm. Negative differences (packing noise) are clipped to 0. Verified
  on 1950 and 2025: the clipped amount is 2.6 × 10⁻⁶ of the total (0.000004 mm/day on average) — negligible.
* **Day definition:** the Türkiye local day is the fixed UTC+3 day. An hourly amount belongs to the day that contains its *interval*, so the local day
  is the sum of the 24 amounts whose interval end stamps are 22 UTC (D−1) … 21 UTC (D), i.e. the accumulation interval 21 UTC (D−1) → 21 UTC (D).
  (For temperature, instantaneous values at 21 … 20 UTC were used; for an accumulated field the interval convention is the correct counterpart.)
  The UTC day (variable `pr_utc`) is the sum over end stamps 01 UTC (D) … 00 UTC (D+1).
* **Checks built into every build:** (1) the UTC-day sum equals the 00 UTC accumulation of the next day (max difference 1 × 10⁻⁴ mm, mean 4 × 10⁻⁶ mm);
  (2) the local day equals the independent “boundary” formula `acc(00 UTC D) − acc(21 UTC D−1) + acc(21 UTC D)` (same difference); (3) stored values versus a
  plain-loop per-cell recomputation from the raw files for Rize, İzmir, Konya, Kırşehir in 1950 and 2025 (max difference 0.005 mm = half the storage step).
* **Missing days:** the archive starts 1950-01-01 01 UTC, so the local day 1 January 1950 (needs 22–23 UTC of 31 Dec 1949) is missing; the UTC day 1 January
  1950 exists. For 2025 the 00 UTC stamp of 1 Jan 2026 is not in the archive, so the UTC day 31 Dec 2025 is missing; the local day 31 Dec 2025 is complete.
  All indices use the local day (`pr_utc3`). A year (season) with < 95 % valid days is set to missing; 1950 is computed from 364 days (PTOT/PRCPTOT can be
  low by one day’s rain, ≈ 0.3 %).

## 2. Daily archive `Gunluk/tp/P_daily_YYYY.nc`

Variables `pr_utc3` (primary) and `pr_utc`: uint16, `scale_factor = 0.01` mm, 65535 = missing (maximum 655.34 mm; the real maxima are ≈ 120 mm in the checked
years, and the build stops if any value would overflow), dimensions (date, latitude, longitude), CF-1.8 attributes, `MANIFEST.csv` (sha256, valid days, land cells) beside the files.
*Decision:* 0.01 mm instead of 0.1 mm so that rounding does not blur the 1 mm wet-day threshold (with 0.1 mm, days of 0.95–0.99 mm would be counted wet). Wet-day
tests compare the stored integer (≥ 100).

## 3. Indices (annual, per cell; wet day = local-day precipitation ≥ 1 mm)

| Group | Index | Definition |
|---|---|---|
| totals | PRCPTOT | sum of precipitation on wet days (ETCCDI) |
| | PTOT | sum over all days, no threshold (not an ETCCDI index; drizzle included) |
| seasonal | DJF/MAM/JJA/SON_PTOT | totals over all days of Dec–Feb (**assigned to the year of January**; DJF 1950 missing), Mar–May, Jun–Aug, Sep–Nov |
| days | R1mm, R10mm, R20mm | days with ≥ 1, ≥ 10, ≥ 20 mm |
| | CDD, CWD | longest run of dry (< 1 mm) / wet (≥ 1 mm) days within the calendar year |
| intensity | SDII | PRCPTOT / R1mm |
| | Rx1day, Rx5day | maximum 1-day amount; maximum sum over 5 consecutive days (windows lying fully inside the year) |
| | R95p, R99p | sum of amounts on days above the 95th / 99th percentile of the 1961–1990 wet-day amounts of that cell |
| | R95pTOT | 100 · R95p / PRCPTOT |

* **Spells across year boundaries:** CDD/CWD and Rx5day are computed within each calendar year (RClimDex/ETCCDI practice, also xclim’s default for annual
  resampling): a dry spell that straddles 31 December contributes its two parts to the two years separately. Missing days break a run.
* **Percentiles:** per cell one threshold for the whole year, from all wet days (≥ 1 mm) in 1961–1990 (≈ 2 000–4 000 values), Hyndman–Fan type 8
  (same as the temperature indices); days *strictly above* the threshold count. No bootstrap (ETCCDI applies it to calendar-day percentiles of temperature, not to
  the wet-day percentiles). Cells with < 20 wet days in the base period have undefined R95p/R99p (none expected in Türkiye).
* PRCPTOT and PTOT differ by the drizzle (< 1 mm days). ERA5-Land has many drizzle days, so PTOT − PRCPTOT is large (see 6).
* Normal: mean of 1991–2020. Anomaly = value − normal; for totals the web UI also shows 100·(value − normal)/normal (cells with a normal < 10 mm are blank).
* Trends 1950–2025 and 1981–2025: Theil–Sen slope per decade, Hamed–Rao (1998) modified Mann–Kendall (two-sided), Benjamini–Hochberg FDR α = 0.10
  over the Türkiye-mask cells (7 958); same p_crit applied outside the mask. Constant series (e.g. R20mm = 0 in dry cells) are not tested (fdr = 255).

## 4. Files

`nc/precip_indices_<group>_1950-2025.nc`, `precip_normals_1991-2020.nc`, `precip_trends_<period>.nc`; `web/` with the same binary conventions as
`veri/indisler` (`cells.bin`, `<IDX>.bin` int16 year-major, `<IDX>_normal.bin`, `<IDX>_trend.bin`, `meta.json`). Integer scales: totals 0.5 mm (range ±16 383 mm),
seasonal totals 0.1 mm, Rx1day/Rx5day 0.1 mm, SDII 0.01 mm/day, counts 1, R95pTOT 0.01 %.

## 5. Türkçe özet

ERA5-Land saatlik toplam yağışı (`tp`) 00 UTC’den itibaren birikimlidir; 00 UTC damgası bir önceki günün 24 saatlik toplamıdır. Saatlik tutar ardışık birikimlerin
farkıyla bulunur (01 UTC damgası olduğu gibi), küçük negatifler sıfırlanır (toplamın milyonda 3’ü). Gün, Türkiye yerel günüdür (sabit UTC+3: 21 UTC–21 UTC aralığı).
Islak gün ≥ 1 mm. Göstergeler ETCCDI tanımlıdır; PTOT (tüm günler) ve mevsim toplamları ek verilmiştir. R95p/R99p eşikleri 1961–1990 ıslak gün yağışlarının
persantilleridir. Normal 1991–2020; eğilim Sen + Hamed–Rao MK, FDR α = 0,10.

**Sınırlılıklar.** (i) ERA5-Land’de çise fazlalığı: gözlemden çok sayıda 1 mm altı yağışlı gün, dolayısıyla ıslak gün sayısı yüksek, CDD kısa olabilir; PRCPTOT ve
PTOT ayrı verilir. (ii) Konvektif ve yerel şiddetli yağış 0,1° hücre ortalamasında sönümlenir; Rx1day, R20mm, R99p istasyon değerlerinin altında kalabilir. (iii) 1979
öncesi (uydu öncesi) kuvvetleme daha belirsizdir; gözlem sistemi değişiklikleri sahte eğilim üretebilir; 1981–2025 daha güvenilirdir. (iv) Hücre değeri, istasyon
ölçümü değildir; dağlık ve kıyı hücrelerinde yükseklik farkı önemlidir. (v) Kar yağışı su eşdeğeri olarak yağışa dahildir.

## 6. Validation numbers

See `SANITY.md` (generated by the run): nearest-cell 1991–2020 PRCPTOT for Rize, İzmir, Konya, Kırşehir; 2025 indices recomputed by plain loops; Türkiye-mean series
and trends; share of FDR-significant cells.
