def _wait_for_cascade(page, select_locator, previous_count: int, timeout_ms: int = 15000) -> None:
    """Wait until the dependent <select> has a different option count, i.e. its AJAX reload landed."""
    page.wait_for_function(
        """([el, prev]) => el.options.length !== prev""",
        arg=[select_locator.element_handle(), previous_count],
        timeout=timeout_ms,
    )
