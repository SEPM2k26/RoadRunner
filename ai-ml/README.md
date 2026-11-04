# 🤖 RoadRunner AI/ML — Trip Delay Prediction

This module contains the data preparation pipeline, machine learning models, and FastAPI inference service for predicting transit delays based on trip attributes, time of day, route history, and active road incidents.

---

## 📁 Directory Structure

```
ai-ml/
├── dataset/
│   ├── raw/
│   │   └── clean_data.csv          # 2,000 synthetic trip delay records
│   └── processed/
│       ├── train.csv               # 1,600 training samples (80%)
│       ├── test.csv                # 400 holdout test samples (20%)
│       └── data_report.json        # Dataset statistics & feature correlations
├── prepare_data.py                 # Pipeline: generate data, clean, and train/test split
├── train.py                        # Model training (Linear Regression & Random Forest)
├── app.py                          # FastAPI prediction microservice (port 8000)
├── model.pkl                       # Serialized trained Random Forest Regressor
├── scaler.pkl                      # Serialized StandardScaler for feature normalization
├── model_metadata.json             # Model metrics, feature importances, and versioning
└── requirements.txt                # Python dependencies
```

---

## 📊 Dataset Specifications

The raw dataset (`dataset/raw/clean_data.csv`) is generated with realistic transit delay dynamics:
- **Base delay**: Route historical average delay
- **Distance variance**: Longer routes exhibit proportional variance
- **Peak hours**: +8 minutes penalty during rush hours (07:00–10:00, 17:00–20:00)
- **Weekend relief**: -3 minutes reduction on weekends (Saturday / Sunday)
- **Active incidents**: +5 minutes penalty per active road bottleneck
- **Stochastic noise**: Normal distribution ($\mu=0, \sigma=4$)

### Feature Schema
| Feature | Type | Range / Values | Description |
| :--- | :--- | :--- | :--- |
| `route_distance` | float | 20.0 – 300.0 km | Physical distance of the transit route |
| `departure_hour` | int | 0 – 23 | Scheduled departure hour |
| `day_of_week` | int | 0 – 6 (0 = Mon, 6 = Sun) | Day of departure |
| `historical_avg_delay` | float | 0.0 – 40.0 min | Historical rolling mean delay for the route |
| `active_incidents` | int | 0 – 5 | Number of active traffic incidents on route |
| `is_peak_hour` | int (binary) | 0 or 1 | Rush hour flag (7–10 AM, 5–8 PM) |
| `is_weekend` | int (binary) | 0 or 1 | Weekend flag (Saturday or Sunday) |
| **`delay_minutes`** *(Target)* | float | 0.0 – 120.0 min | Predicted trip delay |

---

## 📈 Evaluation Results (20% Holdout Test Set)

Evaluated on the 400-sample test set (`dataset/processed/test.csv`):

| Model | MAE (Mean Absolute Error) | RMSE (Root Mean Squared Error) | $R^2$ Score | Status |
| :--- | :---: | :---: | :---: | :--- |
| **Linear Regression Baseline** | 3.08 min | 3.82 min | 0.8871 | Baseline |
| **Random Forest Regressor** | **3.42 min** | **4.18 min** | **0.8653** | **Production (`model.pkl`)** |

### Feature Importance (Random Forest)
1. **`active_incidents`**: 60.4%
2. **`route_distance`**: 14.4%
3. **`is_peak_hour`**: 11.8%
4. **`historical_avg_delay`**: 11.0%
5. **`day_of_week`**: 1.2%
6. **`departure_hour`**: 0.9%
7. **`is_weekend`**: 0.3%

---

## 🚀 Running the Pipeline

### 1. Prepare Data (Generate raw synthetic data and train/test splits)
```bash
python prepare_data.py
```

### 2. Train and Evaluate Models
```bash
python train.py
```

### 3. Start the FastAPI Prediction Server
```bash
uvicorn app:app --reload --port 8000
```
API Documentation will be available at `http://localhost:8000/docs`.

