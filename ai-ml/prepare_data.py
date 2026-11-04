"""
RoadRunner — AI/ML Data Preparation Pipeline
Generates realistic synthetic trip data, saves raw clean_data.csv,
and divides into train/test datasets for delay prediction modeling.
"""

from pathlib import Path
import json
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

RANDOM_STATE = 42
BASE_DIR = Path(__file__).resolve().parent
RAW_DIR = BASE_DIR / 'dataset' / 'raw'
PROCESSED_DIR = BASE_DIR / 'dataset' / 'processed'


def generate_synthetic_clean_data(n_samples: int = 2000, random_state: int = RANDOM_STATE) -> pd.DataFrame:
    """
    Generate synthetic trip delay data reflecting realistic transit patterns:
      - base delay proportional to route historical average
      - route distance adds variance / delay
      - peak-hour congestion (7-10am, 5-8pm adds delay)
      - weekend relief (Sat/Sun reduces delay)
      - incident penalty (each active incident adds ~5 min)
      - normal noise
    """
    rng = np.random.default_rng(random_state)

    trip_ids = [f"T{i:05d}" for i in range(1, n_samples + 1)]
    route_distance = rng.uniform(20.0, 300.0, n_samples).round(2)
    departure_hour = rng.integers(0, 24, n_samples)
    day_of_week = rng.integers(0, 7, n_samples)
    historical_avg_delay = rng.uniform(0.0, 40.0, n_samples).round(2)
    active_incidents = rng.integers(0, 6, n_samples)

    peak_hours = np.isin(departure_hour, list(range(7, 11)) + list(range(17, 21)))
    weekend = np.isin(day_of_week, [5, 6])

    delay = (
        0.30 * historical_avg_delay
        + 0.05 * route_distance
        + 8.0 * peak_hours.astype(float)
        - 3.0 * weekend.astype(float)
        + 5.0 * active_incidents
        + rng.normal(0.0, 4.0, n_samples)
    ).clip(0.0, 120.0).round(2)

    df = pd.DataFrame({
        'trip_id': trip_ids,
        'route_distance': route_distance,
        'departure_hour': departure_hour,
        'day_of_week': day_of_week,
        'historical_avg_delay': historical_avg_delay,
        'active_incidents': active_incidents,
        'delay_minutes': delay,
    })
    return df


def preprocess_data(df: pd.DataFrame) -> pd.DataFrame:
    """Engineer binary peak hour & weekend flags and clean records."""
    processed = df.copy()
    processed['is_peak_hour'] = processed['departure_hour'].apply(
        lambda h: 1 if (7 <= h <= 10 or 17 <= h <= 20) else 0
    )
    processed['is_weekend'] = processed['day_of_week'].apply(
        lambda d: 1 if d >= 5 else 0
    )
    processed.dropna(subset=['delay_minutes'], inplace=True)
    return processed


def prepare_and_split_data(
    n_samples: int = 2000,
    test_size: float = 0.2,
    random_state: int = RANDOM_STATE
):
    """Orchestrate data generation, storage in raw clean_data.csv, and split into train/test."""
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    print(f"[1/4] Generating {n_samples} synthetic trip records...")
    raw_df = generate_synthetic_clean_data(n_samples=n_samples, random_state=random_state)

    raw_path = RAW_DIR / 'clean_data.csv'
    raw_df.to_csv(raw_path, index=False)
    print(f"      Saved raw synthetic clean data -> {raw_path}")

    print("[2/4] Preprocessing features...")
    processed_df = preprocess_data(raw_df)

    feature_cols = [
        'route_distance', 'departure_hour', 'day_of_week',
        'historical_avg_delay', 'active_incidents',
        'is_peak_hour', 'is_weekend',
    ]
    target_col = 'delay_minutes'
    full_cols = feature_cols + [target_col]

    print(f"[3/4] Dividing into train ({(1 - test_size) * 100:.0f}%) and test ({test_size * 100:.0f}%) datasets...")
    train_df, test_df = train_test_split(
        processed_df[full_cols],
        test_size=test_size,
        random_state=random_state
    )

    train_path = PROCESSED_DIR / 'train.csv'
    test_path = PROCESSED_DIR / 'test.csv'
    train_df.to_csv(train_path, index=False)
    test_df.to_csv(test_path, index=False)
    print(f"      Saved train dataset ({len(train_df)} rows) -> {train_path}")
    print(f"      Saved test dataset  ({len(test_df)} rows) -> {test_path}")

    # Generate data report
    report = {
        'raw_rows': len(raw_df),
        'processed_rows': len(processed_df),
        'train_rows': len(train_df),
        'test_rows': len(test_df),
        'split_ratio': f"{(1 - test_size) * 100:.0f}/{test_size * 100:.0f}",
        'random_state': random_state,
        'features': feature_cols,
        'target': target_col,
        'target_stats': {
            'mean': float(round(raw_df[target_col].mean(), 3)),
            'std': float(round(raw_df[target_col].std(), 3)),
            'min': float(round(raw_df[target_col].min(), 2)),
            'max': float(round(raw_df[target_col].max(), 2)),
        },
        'correlations_with_delay': {
            col: float(round(processed_df[col].corr(processed_df[target_col]), 4))
            for col in feature_cols
        }
    }
    report_path = PROCESSED_DIR / 'data_report.json'
    with open(report_path, 'w') as f:
        json.dump(report, f, indent=2)
    print(f"[4/4] Saved dataset report -> {report_path}")

    return raw_df, train_df, test_df, report


if __name__ == '__main__':
    prepare_and_split_data()

