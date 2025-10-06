def preprocess(data, scale=1.0):
    """Preprocess the input data by scaling."""
    return [x * scale for x in data]
