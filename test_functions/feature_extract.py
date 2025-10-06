def feature_extract(data, threshold=0.5):
    """Extract features above a threshold from data."""
    return [x for x in data if x > threshold]
