from ..state import S


def _set_location(page, lat, lon):
    """Point the browser's geolocation at the plot (the viewer's own "my location" button then goes there)."""
    if lat is not None and lon is not None:
        try:
            S["context"].set_geolocation({"latitude": float(lat), "longitude": float(lon), "accuracy": 5})
            perm = page.evaluate("() => navigator.permissions ? navigator.permissions.query({name: 'geolocation'}).then(p => p.state) : 'n/a'")
            print(f"[tngis] location permission: {perm}", flush=True)
        except Exception as e:
            print(f"[tngis] could not set the location: {e}", flush=True)
