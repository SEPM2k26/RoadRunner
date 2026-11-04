"""
RoadRunner — AI/ML Trip Delay Prediction
Model Training & Evaluation Pipeline

Features:
  - route_distance      : float (km)
  - departure_hour      : int   (0-23)
  - day_of_week         : int   (0=Mon, 6=Sun)
  - historical_avg_delay: float (minutes)
  - active_incidents    : int   (count)
  - is_peak_hour        : int   (binary flag)
  - is_weekend          : int   (binary flag)

Target:
  - delay_minutes       : float (predicted delay in minutes)

Models:
  1. Linear Regression (baseline with StandardScaler)
  2. Random Forest Regressor (main model)

Evaluation:
  - MAE (Mean Absolute Error)
  - RMSE (Root Mean Squared Error)
  - R² Score
"""

import sys
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

import json
import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import Pipeline

from prepare_data import prepare_and_split_data

RANDOM_STATE = 42
BASE_DIR = Path(__file__).resolve().parent
PROCESSED_DIR = BASE_DIR / 'dataset' / 'processed'
RAW_DIR = BASE_DIR / 'dataset' / 'raw'

FEATURE_COLS = [
    'route_distance', 'departure_hour', 'day_of_week',
    'historical_avg_delay', 'active_incidents',
    'is_peak_hour', 'is_weekend',
]
TARGET_COL = 'delay_minutes'


def load_datasets():
    """Load train.csv and test.csv, preparing data if not already present."""
    train_path = PROCESSED_DIR / 'train.csv'
    test_path = PROCESSED_DIR / 'test.csv'

    if not train_path.exists() or not test_path.exists():
        print("[Notice] Processed datasets not found. Running prepare_data pipeline...")
        prepare_and_split_data(n_samples=2000, test_size=0.2, random_state=RANDOM_STATE)

    train_df = pd.read_csv(train_path)
    test_df = pd.read_csv(test_path)
    return train_df, test_df


def train_and_evaluate():
    print("=" * 65)
    print("  RoadRunner — Trip Delay Prediction Model Training & Evaluation")
    print("=" * 65)

    train_df, test_df = load_datasets()
    print(f"\n[Dataset] Loaded from {PROCESSED_DIR}")
    print(f"  • Raw source : dataset/raw/clean_data.csv")
    print(f"  • Train split: {len(train_df)} samples")
    print(f"  • Test split : {len(test_df)} samples")
    print(f"  • Features   : {FEATURE_COLS}")
    print(f"  • Target     : {TARGET_COL}\n")

    X_train = train_df[FEATURE_COLS]
    y_train = train_df[TARGET_COL]
    X_test = test_df[FEATURE_COLS]
    y_test = test_df[TARGET_COL]

    results = {}

    # ─── Model 1: Linear Regression (Baseline) ───────────────────────
    print("-- Linear Regression (Baseline) --")
    lr_pipe = Pipeline([
        ('scaler', StandardScaler()),
        ('model', LinearRegression()),
    ])
    lr_pipe.fit(X_train, y_train)
    y_pred_lr = lr_pipe.predict(X_test).clip(0)

    lr_mae = float(mean_absolute_error(y_test, y_pred_lr))
    lr_rmse = float(np.sqrt(mean_squared_error(y_test, y_pred_lr)))
    lr_r2 = float(r2_score(y_test, y_pred_lr))
    print(f"  MAE  : {lr_mae:.2f} min")
    print(f"  RMSE : {lr_rmse:.2f} min")
    print(f"  R²   : {lr_r2:.4f}")
    results['linear_regression'] = {'mae': lr_mae, 'rmse': lr_rmse, 'r2': lr_r2}

    # ─── Model 2: Random Forest Regressor (Production Model) ────────
    print("\n-- Random Forest Regressor (Production) --")
    rf = RandomForestRegressor(
        n_estimators=200,
        max_depth=10,
        min_samples_leaf=5,
        random_state=RANDOM_STATE,
        n_jobs=-1,
    )
    rf.fit(X_train, y_train)
    y_pred_rf = rf.predict(X_test).clip(0)

    rf_mae = float(mean_absolute_error(y_test, y_pred_rf))
    rf_rmse = float(np.sqrt(mean_squared_error(y_test, y_pred_rf)))
    rf_r2 = float(r2_score(y_test, y_pred_rf))
    print(f"  MAE  : {rf_mae:.2f} min")
    print(f"  RMSE : {rf_rmse:.2f} min")
    print(f"  R²   : {rf_r2:.4f}")
    results['random_forest'] = {'mae': rf_mae, 'rmse': rf_rmse, 'r2': rf_r2}

    # Feature importances
    importances = {
        col: float(imp)
        for col, imp in zip(FEATURE_COLS, rf.feature_importances_.round(4))
    }
    print(f"\n  Feature importances: {importances}")

    # ─── Model Comparison ───────────────────────────────────────────
    print("\n-- Model Comparison on Test Dataset --")
    print(f"  {'Model':<30} {'MAE':>10} {'RMSE':>10} {'R²':>10}")
    print(f"  {'-'*30} {'-'*10} {'-'*10} {'-'*10}")
    print(f"  {'Linear Regression Baseline':<30} {lr_mae:>9.2f}m {lr_rmse:>9.2f}m {lr_r2:>10.4f}")
    print(f"  {'Random Forest (Production)':<30} {rf_mae:>9.2f}m {rf_rmse:>9.2f}m {rf_r2:>10.4f}")

    winner = 'random_forest' if rf_r2 >= lr_r2 else 'linear_regression'
    print(f"\n  [Selected] Best performing model: {winner}")

    # ─── Save Artifacts ─────────────────────────────────────────────
    # Fit and save scaler on training data
    scaler = StandardScaler()
    scaler.fit(X_train)
    joblib.dump(scaler, BASE_DIR / 'scaler.pkl')

    # Save trained production model
    joblib.dump(rf, BASE_DIR / 'model.pkl')

    # Save detailed metadata
    metadata = {
        'model': 'RandomForestRegressor',
        'model_class': 'RandomForestRegressor',
        'version': 'v1',
        'data_source': 'dataset/raw/clean_data.csv',
        'train_file': 'dataset/processed/train.csv',
        'test_file': 'dataset/processed/test.csv',
        'train_samples': len(X_train),
        'test_samples': len(X_test),
        'features': FEATURE_COLS,
        'target': TARGET_COL,
        'metrics': results,
        'feature_importances': importances,
        'note': (
            'Trained on 1600 samples, evaluated on 400 holdout test samples. '
            'Dataset generated and preprocessed into raw clean_data.csv and processed train/test splits.'
        ),
    }

    metadata_path = BASE_DIR / 'model_metadata.json'
    with open(metadata_path, 'w') as f:
        json.dump(metadata, f, indent=2)

    print(f"\n[Saved] Artifacts successfully updated:")
    print(f"  • Model    -> {BASE_DIR / 'model.pkl'}")
    print(f"  • Scaler   -> {BASE_DIR / 'scaler.pkl'}")
    print(f"  • Metadata -> {metadata_path}")
    print("=" * 65)

    return metadata


if __name__ == '__main__':
    train_and_evaluate()
