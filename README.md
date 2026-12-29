# AlcoStop

An iPhone widget that tracks units of alcohol against a weekly limit (14 units by default, the UK guideline). Tap a drink to log it, from the Home Screen or the Lock Screen.

| Drink | Counted as | Units |
|---|---|---|
| Large red | 250 ml at 14% | 3.5 |
| Small red | 125 ml at 14% | 1.75 |
| Large white | 250 ml at 12% | 3 |
| Small white | 125 ml at 12% | 1.5 |
| Pint | 568 ml at 4.8% | 2.7 |
| Bottle | 330 ml at 5% | 1.7 |

On the Lock Screen the wine buttons log a small glass: tap twice for a large one.

## Files

- `widget/widget.js`: the widget. To change a drink, edit `DRINKS` at the top.
- `widget/widget.json`: its name, look and settings.

The widget runs inside the Claude app (iOS 26.4 or later), not as a standalone app. A push here does not update the widget on a phone. The drink log is not part of this repository.
