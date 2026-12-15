def _make_dialog_handler(alerts: list):
    """A "dialog" handler that records each message in `alerts` and accepts the dialog."""
    def on_dialog(d):
        alerts.append(d.message)
        try:
            d.accept()
        except Exception:
            pass
    return on_dialog
