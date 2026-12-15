def _select_by_code_when_ready(select_locator, code: str, timeout: int = 15000) -> None:
    """Wait for the option with this value to arrive through the cascade, then select it."""
    select_locator.locator(f'option[value="{code}"]').wait_for(state="attached", timeout=timeout)
    select_locator.select_option(value=code)
