def _detach_dialog(page, on_dialog) -> None:
    try:
        page.remove_listener("dialog", on_dialog)
    except Exception:
        pass
