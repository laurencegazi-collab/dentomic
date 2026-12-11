"""Shared page shell for the legal pages, taken from the existing design (header, contents list, footer)."""
import re, html as H
import os as _os
FINAL = _os.environ.get("LEGAL_FINAL") == "1"  # final pages for the live site: no draft banner, written to frontend/legal-live
ROOT = _os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))) + "/frontend/" + ("legal-live/" if FINAL else "")
import os
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + "/"
SRC = open(REPO + "reference/legal-2026-11-21/privacy.html", encoding="utf-8").read()
HEADER = SRC[SRC.index('<header class="lg-top">'):SRC.index("</header>") + 9]
LINKS = [("privacy.html", "Privacy policy"), ("terms.html", "Terms of service"), ("cookies.html", "Cookie policy"),
         ("dpa.html", "Data processing agreement"), ("subprocessors.html", "Sub-processors"), ("patient-notice.html", "Patient recording notice")]
BASE = ('<div class="lg-foot-base"><span>© 2026 Dentomic Ltd. Registered in England and Wales, company number 17578887. '
        'Registered office: 71-75 Shelton Street, Covent Garden, London WC2H 9JQ. dentomic is a trading name of Dentomic Ltd.</span>'
        "<span>Registered with the Information Commissioner's Office, reference ZC302109.</span></div>")
DRAFT = ('<div class="lg-draft" role="note"><b>Draft for legal and DPO review, {date}.</b> Not yet in force. '
         'It describes dentomic as configured on {date} for the private pilot.</div>')

def page(fname, title, desc, updated, summary, body, draft=None):
    draft = (not FINAL) if draft is None else draft
    ids = re.findall(r'<h2 id="([^"]+)">(?:\d+\.\s*)?(.*?)</h2>', body)
    toc = "".join(f'<li><a href="#{i}">{re.sub("<[^>]+>", "", t)}</a></li>' for i, t in ids)
    nav = "".join(f'<a href="{h}"{" aria-current=\"page\"" if h == fname else ""}>{t}</a>' for h, t in LINKS)
    summ = ('<div class="lg-summary">\n  <h2>In short</h2>\n  <ul>\n' + "".join(f"    <li>{s}</li>\n" for s in summary) + "  </ul>\n</div>\n") if summary else ""
    return f"""<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · dentomic</title>
<meta name="description" content="{H.escape(desc)}">
<link rel="stylesheet" href="css/fonts.css">
<link rel="stylesheet" href="css/legal.css">
<link rel="stylesheet" href="css/theme-2026.css">
<link rel="stylesheet" href="css/legal-2026.css">
</head>
<body>
{HEADER}
<div class="lg-wrap">
  <nav class="lg-toc" aria-label="On this page"><h2>On this page</h2><ol>{toc}</ol></nav>
  <main class="lg-doc" id="main">
<h1>{title}</h1>
<p class="lg-meta">Last updated {updated}</p>
{DRAFT.format(date=updated) if draft else ""}
{summ}
{body}
  </main>
</div>
<footer class="lg-foot">
  <div class="lg-foot-in">
    <nav aria-label="Legal">{nav}<a href="mailto:hello@dentomic.co.uk">hello@dentomic.co.uk</a></nav>
    {BASE}
  </div>
</footer>
<script src="js/legal-toc.js" defer></script>
</body>
</html>
"""

def table(headers, rows):
    th = "".join(f"<th>{h}</th>" for h in headers)
    tr = "".join("<tr>" + "".join(f'<td data-label="{H.escape(re.sub("<[^>]+>", "", headers[i]))}">{c}</td>' for i, c in enumerate(r)) + "</tr>" for r in rows)
    return f'<div class="lg-tablewrap"><table class="lg-table"><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table></div>'
