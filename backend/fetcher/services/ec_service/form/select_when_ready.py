import re


def _select_when_ready(select_locator, label_text: str, timeout: int = 15000) -> None:
    """Wait for an option whose text contains label_text (case-insensitive), then select it."""
    option_locator = select_locator.locator("option").filter(
        has_text=re.compile(re.escape(label_text.strip()), re.IGNORECASE))
    option_locator.first.wait_for(state="attached", timeout=timeout)
    select_locator.select_option(label=option_locator.first.inner_text().strip())
