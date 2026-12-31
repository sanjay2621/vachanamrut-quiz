# Per-part constants of buildpsm.py and export.py (Part 3)
import re

PART = 3
TITLE_GU = 'બ્રહ્મસ્વરૂપ શ્રી પ્રમુખસ્વામી મહારાજ : ભાગ ૩'
TITLE_EN = 'Brahmaswarup Shri Pramukh Swami Maharaj, Part 3'
FROM, TO = 1975, 1978
LAST_PAGE = 585   # fix lines past this PDF page are ignored
FIX_DROP = list(range(345, 353)) + [433, 434]   # English footnotes

def offset(pdf_page): return 30   # printed page = PDF page - 30

HEAD = re.compile(r'\s*(પરમારથ કારણ જગ વિચરત|આવા બ્રહ્મ સૃષ્ટિમાં ન ભાળ્યા|પૂર્વમાં પ્રગટ[યચ્]+ા ને પશ[્ચ્રિ્વિ]+મ પ્રકાશ્યા|આવા સંત લાગે મુને પ્યારા રે\.\.\.)\s*[:ઃ]+\s*૧૯૭[૫-૮]\s*[૦-૯પ]{0,3}')
FIXT = {'આવું રોજ થાય છે?': 'આવું રોજ થાય છે ?', 'રસપ્રચુર આમ્ર-વિનનોદ': 'રસપ્રચુર આમ્ર-વિનોદ', 'બ્રમરષિનો પ્રભુપ્રેમ': 'બ્રહ્મર્ષિનો પ્રભુપ્રેમ', 'ગુણાતીતઃ સ ઉચ્યતે': 'गुणातीतः स उच्यते'}
DROP = {93: range(1, 99), 214: range(2, 99), 375: range(3, 99), 448: range(5, 999)}  # chapter-title scraps, photo pages
YEARS = [(1975, 1, 'પરમારથ કારણ જગ વિચરત'), (1976, 94, 'આવા બ્રહ્મ સૃષ્ટિમાં ન ભાળ્યા'),
         (1977, 215, 'પૂર્વમાં પ્રગટ્યા ને પશ્ચિમ પ્રકાશ્યા'), (1978, 376, 'આવા સંત લાગે મુને પ્યારા રે...')]
