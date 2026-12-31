# Per-part constants of buildpsm.py and export.py (Part 4)
import re

PART = 4
TITLE_GU = 'બ્રહ્મસ્વરૂપ શ્રી પ્રમુખસ્વામી મહારાજ : ભાગ ૪'
TITLE_EN = 'Brahmaswarup Shri Pramukh Swami Maharaj, Part 4'
FROM, TO = 1979, 1982
LAST_PAGE = 675
FIX_DROP = []

# printed page = PDF page - 90, and - 88 from PDF page 102 (printed pages 12-13 are missing from the scan)
def offset(pdf_page): return 90 if pdf_page < 102 else 88

# running headers: "<chapter> : <year> <page>" on right pages, "<page> <book> : ૪" on left pages
HEAD = re.compile(r'\s*(?:(?:હ[ંં]?રિ હરિ રટન? નિર[ંે]તર\.*|દુનિયાનાં (?:દ્વારે|દ્દારે|હારે) (?:દ્વિ|હ્વિ|હિ|દ્રિ)શા?તાબ્દીના દુંદુ?ભિ|સમૈયો તે થયો ઘણો સારો|મેઘ જેવા સહુના સુખધામ)\s*[:ઃ]+\s*૧૯(?:૭૯|૮[૦-૨])\s*[૦-૯પ]{0,3}'
                  r'|[૦-૯પ]{0,3}\s*બ્રહ્મસ્વરૂપ શ્રી પ્રમુખસ્વામી મહારાજ\s*[:ઃ]+\s*૪(?![૦-૯]))')
FIXT = {}
# year-divider pages and photo scraps: {section: paragraph indices}
DROP = {111: range(11, 99), 280: range(4, 99), 394: range(10, 99), 504: range(15, 99)}
YEARS = [(1979, 1, 'હરિ હરિ રટન નિરંતર...'), (1980, 112, 'દુનિયાનાં દ્વારે દ્વિશતાબ્દીના દુંદુભિ'),
         (1981, 281, 'સમૈયો તે થયો ઘણો સારો'), (1982, 395, 'મેઘ જેવા સહુના સુખધામ')]
