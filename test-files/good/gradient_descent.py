import numpy as np


def gradient_descent(X, y, lr=0.01, epochs=1000):
    """Fit linear regression weights with batch gradient descent."""
    w = np.zeros(X.shape[1])
    for _ in range(epochs):
        grad = X.T @ (X @ w - y) / len(y)
        w -= lr * grad
    return w


if __name__ == "__main__":
    X = np.c_[np.ones(4), [1.4, 1.6, 1.7, 1.875]]
    y = np.array([2.45, 3.12, 2.79, 3.08])
    print(gradient_descent(X, y))
