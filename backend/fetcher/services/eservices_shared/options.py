"""_options: (value, text) pairs of a <select>."""


def _options(select_locator) -> list[tuple[str, str]]:
    return [((o.get_attribute("value") or "").strip(), o.inner_text().strip())
            for o in select_locator.locator("option").all()]
