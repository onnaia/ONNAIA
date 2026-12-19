#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Génère « Pack Complet de Suivi de Travaux & Rénovation » (.xlsx)
compatible Microsoft Excel (2010+) et Google Sheets.

Usage : python3 generer_pack_travaux.py [chemin_sortie.xlsx]
"""
import sys
import datetime as dt

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.formatting.rule import FormulaRule, CellIsRule, DataBarRule
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.hyperlink import Hyperlink
from openpyxl.comments import Comment
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
from openpyxl.utils import get_column_letter as L
from openpyxl.chart import DoughnutChart, BarChart, Reference
from openpyxl.chart.series import DataPoint
from openpyxl.chart.label import DataLabelList
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.chart.axis import ChartLines
from openpyxl.chart.data_source import NumFmt
from openpyxl.chart.layout import Layout, ManualLayout
from openpyxl.chart.title import Title
from openpyxl.chart.text import Text, RichText
from openpyxl.drawing.line import LineProperties
from openpyxl.drawing.text import (Paragraph, ParagraphProperties, CharacterProperties,
                                   RegularTextRun, Font as DrawingFont)

OUT = sys.argv[1] if len(sys.argv) > 1 else "Pack_Suivi_Travaux_Renovation.xlsx"

# --------------------------------------------------------------------------
# Palette & styles
# --------------------------------------------------------------------------
FONT = "Arial"
INK, INK2, MUTED = "1F2933", "52606D", "8A96A3"
SLATE_D, SLATE, SLATE_L, SLATE_XL = "2C3E50", "3E5C76", "E3EAF1", "F2F5F8"
SAGE, SAGE_L, SAGE_STRIPE, SAGE_INK = "5E7D6A", "E6EFE8", "D8E5DB", "2F4A3A"
STRIPE, BORDER, WHITE = "F4F6F8", "D3DAE1", "FFFFFF"
GOOD_F, GOOD_T = "DFF0E3", "1E6B34"
BAD_F, BAD_T = "FBE1DE", "B42318"
WARN_F, WARN_T = "FCE6C8", "8A4B00"
INFO_F, INFO_T = "DCE7F3", "25476A"
NEUT_F, NEUT_T = "E9EDF1", "56626E"
# Couleurs des graphiques (validées daltonisme, ordre fixe)
CHART_COLORS = ["2E6A9E", "E0962B", "3B8C5A", "7D63B0", "C75B4A", "28A0A0", "B8C2CC"]

EUR2 = '#,##0.00 "€";-#,##0.00 "€";"–"'
EUR0 = '#,##0 "€";-#,##0 "€";"–"'
EUR0_KPI = '#,##0 "€";-#,##0 "€";0 "€"'
EUR2_SIGNED = '+#,##0.00 "€";-#,##0.00 "€";"–"'
EUR0_SIGNED = '+#,##0 "€";-#,##0 "€";"–"'
EUR0_SIGNED_KPI = '+#,##0 "€";-#,##0 "€";0 "€"'
PCT_TVA = '[=0]0%;[<0.1]0.0%;0%'
PCT0 = '0%'
PCT_SIGNED = '+0.0%;-0.0%;0.0%'
DATE = 'dd/mm/yyyy'
CHEAPEST = '+#,##0.00 "€";-#,##0.00 "€";"★ Le moins cher"'

N_ROWS = 100  # lignes de saisie (Suivi + Achats)


def font(sz=10, b=False, color=INK, i=False, u=None):
    return Font(name=FONT, size=sz, bold=b, italic=i, color=color, underline=u)


def fill(hex_):
    return PatternFill("solid", start_color=hex_, end_color=hex_)


THIN = Side(style="thin", color=BORDER)
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
NOBORDER = Border()
UNLOCK = Protection(locked=False)
LOCK = Protection(locked=True)


def al(h="left", v="center", wrap=False, indent=0):
    return Alignment(horizontal=h, vertical=v, wrap_text=wrap, indent=indent)


def style(c, f=None, bg=None, a=None, b=None, fmt=None, prot=None):
    if f is not None:
        c.font = f
    if bg is not None:
        c.fill = fill(bg)
    if a is not None:
        c.alignment = a
    if b is not None:
        c.border = b
    if fmt is not None:
        c.number_format = fmt
    if prot is not None:
        c.protection = prot
    return c


def merge(ws, rng, value=None, f=None, bg=None, a=None, b=None, fmt=None, prot=None):
    """Fusionne et applique le style à toutes les cellules de la plage."""
    ws.merge_cells(rng)
    first = rng.split(":")[0]
    for row in ws[rng]:
        for c in row:
            style(c, f=f, bg=bg, b=b, a=a, fmt=fmt, prot=prot)
    if value is not None:
        ws[first].value = value
    return ws[first]


def widths(ws, mapping):
    for col, w in mapping.items():
        ws.column_dimensions[col].width = w


def n_lines(text, width_units, sz=10, bold=False):
    """Estimation prudente du nombre de lignes d'un texte renvoyé à la ligne."""
    cpl = width_units * 1.12 * 10.0 / sz
    if bold:
        cpl *= 0.9
    cpl = max(1, int(cpl))
    total = 0
    for para in str(text).split("\n"):
        n, line = 1, 0
        for w in para.split(" "):
            ln = len(w)
            if line == 0:
                line = ln
            elif line + 1 + ln <= cpl:
                line += 1 + ln
            else:
                n += 1
                line = ln
        total += n
    return total


def height_for(lines, sz=10, pad=7):
    return round(lines * sz * 1.32 + pad, 1)


def rich(*parts):
    """parts : tuples (texte, taille, gras, couleur, italique)."""
    blocks = []
    for p in parts:
        txt, sz, b, color = p[0], p[1], p[2], p[3]
        it = p[4] if len(p) > 4 else False
        blocks.append(TextBlock(InlineFont(rFont=FONT, sz=sz, b=b, i=it, color=color), txt))
    return CellRichText(*blocks)


def note(cell, text, w=260, h=110):
    cm = Comment(text, "Pack Suivi Travaux")
    cm.width, cm.height = w, h
    cell.comment = cm


def page_setup(ws, landscape=True, title_rows=None):
    ws.page_setup.orientation = "landscape" if landscape else "portrait"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_margins.left = ws.page_margins.right = 0.4
    ws.page_margins.top = ws.page_margins.bottom = 0.5
    ws.print_options.horizontalCentered = True
    if title_rows:
        ws.print_title_rows = title_rows


def q(name):
    """Préfixe de référence vers une feuille (apostrophes doublées)."""
    return "'" + name.replace("'", "''") + "'!"


# --------------------------------------------------------------------------
# Classeur & feuilles
# --------------------------------------------------------------------------
NP = "Mode d'emploi & Paramètres"
ND = "Tableau de Bord"
NC = "Comparateur de Devis"
NS = "Suivi Chantier & Paiements"
NM = "Achats Matériaux (DIY)"
P, D, C, S, M = q(NP), q(ND), q(NC), q(NS), q(NM)

wb = Workbook()
wp = wb.active
wp.title = NP
wd = wb.create_sheet(ND)
wc = wb.create_sheet(NC)
ws = wb.create_sheet(NS)
wm = wb.create_sheet(NM)
for sh, color in ((wp, SLATE_D), (wd, SAGE), (wc, "B08A4E"), (ws, SLATE), (wm, "8DA399")):
    sh.sheet_properties.tabColor = color
    sh.sheet_view.showGridLines = False

wb.properties.title = "Pack Complet de Suivi de Travaux & Rénovation"
wb.properties.creator = "Pack Suivi Travaux"
wb.properties.subject = "Suivi de budget, devis, paiements et achats de matériaux"

# ==========================================================================
# 1. MODE D'EMPLOI & PARAMÈTRES
# ==========================================================================
widths(wp, {"A": 2.5, "B": 6, "C": 24, "D": 36, "E": 12, "F": 50, "G": 3,
            "H": 18, "I": 16, "J": 13, "K": 13, "L": 10, "M": 2.5})
W_STEPS = 24 + 36 + 12 + 50          # C:F
W_RIGHT = 18 + 16 + 13 + 13 + 10     # H:L
W_TIPS = 36 + 12 + 50 + 3 + W_RIGHT  # D:L


def section(ws_, rng, text, size=12):
    c = merge(ws_, rng, text, f=font(size, True, SLATE_D), a=al("left", "bottom"),
              b=Border(bottom=Side(style="medium", color=SAGE)))
    return c


merge(wp, "B1:L1", "PACK SUIVI DE TRAVAUX & RÉNOVATION", f=font(22, True, WHITE), bg=SLATE_D,
      a=al("left", "center", indent=1))
wp.row_dimensions[1].height = 46
merge(wp, "B2:L2", "Maison · Appartement  —  Budget, devis, paiements et matériaux  ·  100 % en français, "
      "adapté à la TVA et aux usages du bâtiment en France", f=font(11, False, WHITE, i=True), bg=SLATE,
      a=al("left", "center", indent=1))
wp.row_dimensions[2].height = 26
wp.row_dimensions[3].height = 12

section(wp, "B4:F4", "COMMENT UTILISER CE FICHIER EN 5 ÉTAPES")
section(wp, "H4:L4", "SOMMAIRE DU FICHIER")
wp.row_dimensions[4].height = 26

STEPS = [
    ("Paramétrez votre projet",
     "Dans le cadre « Paramètres du projet » ci-dessous, saisissez le nom du projet, l'adresse, les dates "
     "et l'enveloppe prévue pour les matériaux que vous achetez vous-même. Si besoin, adaptez les listes en "
     "bas de page (pièces, corps de métier) en remplaçant simplement un libellé."),
    ("Effacez les exemples",
     "Les onglets contiennent des exemples chiffrés pour vous montrer le fonctionnement. Sélectionnez les "
     "cellules BLANCHES d'exemple (Ctrl + clic pour plusieurs colonnes) puis appuyez sur Suppr. Ne touchez pas "
     "aux cellules vert sauge : ce sont les formules, elles se mettent à jour toutes seules."),
    ("Comparez les devis",
     "Onglet « Comparateur de Devis » : saisissez jusqu'à 3 devis par poste (montant HT + taux de TVA). "
     "Le moins cher TTC s'affiche en vert. Vérifiez toujours l'attestation d'assurance décennale avant de signer, "
     "puis reportez le devis retenu dans le suivi."),
    ("Suivez le chantier et vos paiements",
     "Onglet « Suivi Chantier & Paiements » : une ligne par poste. Indiquez le budget initial, le devis final TTC "
     "une fois signé, chaque acompte et le solde versés, puis mettez à jour le statut. Listez vos achats de "
     "matériaux dans l'onglet « Achats Matériaux (DIY) »."),
    ("Pilotez votre budget",
     "Le « Tableau de Bord » se met à jour automatiquement : budget, devis validés, déjà payé, reste à payer, "
     "écart en € et en % (vert = dans le budget, rouge = dépassement), récapitulatifs par pièce et par corps "
     "de métier, et graphiques."),
]
SOMMAIRE = [
    (ND, "Vue d'ensemble automatique : indicateurs clés, récapitulatifs par pièce et par corps de métier, graphiques."),
    (NC, "Jusqu'à 3 devis côte à côte par poste ; le moins cher TTC ressort en vert."),
    (NS, "Le cœur du fichier : budget, devis final, acomptes, solde, reste à payer, statut."),
    (NM, "Vos achats en direct, avec marge de sécurité et quantités arrondies à l'unité supérieure."),
    ("Option : verrouiller les formules",
     "Révision > Protéger la feuille (sans mot de passe) : seules les cellules de saisie restent modifiables, "
     "elles sont déjà déverrouillées."),
]
r = 5
for i, (title, body) in enumerate(STEPS, start=1):
    h_left = height_for(1, 11) + height_for(n_lines(body, W_STEPS - 2), 10, 4)
    s_title, s_body = SOMMAIRE[i - 1]
    h_right = height_for(1, 10.5) + height_for(n_lines(s_body, W_RIGHT - 12, 9.5), 9.5, 4)
    wp.row_dimensions[r].height = max(h_left, h_right, 40)
    style(wp.cell(r, 2, i), f=font(18, True, WHITE), bg=SLATE, a=al("center", "center"),
          b=Border(top=Side(style="thick", color=WHITE), bottom=Side(style="thick", color=WHITE)))
    cc = merge(wp, f"C{r}:F{r}", None, bg=SLATE_XL, a=al("left", "center", wrap=True, indent=1),
               b=Border(top=Side(style="thick", color=WHITE), bottom=Side(style="thick", color=WHITE)))
    cc.value = rich((title + "\n", 11, True, SLATE_D), (body, 10, False, INK))
    edge = Border(top=Side(style="thick", color=WHITE), bottom=Side(style="thick", color=WHITE))
    sc = merge(wp, f"H{r}:K{r}" if i < 5 else f"H{r}:L{r}", None, bg=SAGE_L if i < 5 else SLATE_XL,
               a=al("left", "center", wrap=True, indent=1), b=edge)
    if i < 5:
        sc.value = rich((s_title + "\n", 10.5, True, SAGE_INK), (s_body, 9.5, False, INK2))
        lk = wp[f"L{r}"]
        lk.value = "Ouvrir →"
        lk.hyperlink = Hyperlink(ref=f"L{r}", location=q(s_title) + "A1", display="Ouvrir →")
        style(lk, f=font(9.5, True, SLATE, u="single"), bg=SAGE_L, a=al("center", "center"), b=edge)
    else:
        sc.value = rich(("◆ " + s_title + "\n", 10.5, True, SLATE_D), (s_body, 9.5, False, INK2))
    r += 1

wp.row_dimensions[10].height = 14
section(wp, "B11:F11", "LÉGENDE DES COULEURS")
section(wp, "H11:L11", "PARAMÈTRES DU PROJET")
wp.row_dimensions[11].height = 26

LEGEND = [
    (WHITE, "", "Cellule blanche : zone de saisie. Tapez vos propres données (les exemples peuvent être effacés)."),
    (SAGE_L, "ƒx", "Cellule vert sauge : calcul automatique (formule). Ne pas modifier ni effacer."),
    (SLATE, "▼", "En-tête bleu ardoise : colonne à remplir. « ▼ » = menu déroulant : cliquez sur la cellule puis sur la flèche."),
    (SAGE, "ƒx", "En-tête vert sauge : colonne calculée automatiquement."),
    (GOOD_F, "✔", "Vert : devis le moins cher, ou montant dans le budget / économie réalisée."),
    (BAD_F, "!", "Rouge : dépassement de budget ou point de vigilance (garantie décennale non vérifiée…)."),
    (WARN_F, "€", "Orange : poste terminé avec un solde restant à payer (ex. retenue de garantie de 5 %)."),
]
for k, (bg, sym, txt) in enumerate(LEGEND):
    rr = 12 + k
    wp.row_dimensions[rr].height = 22
    chip_font = font(10, True, WHITE if bg in (SLATE, SAGE) else INK2)
    style(wp.cell(rr, 2, sym or None), f=chip_font, bg=bg, a=al("center", "center"),
          b=Border(left=THIN, right=THIN, top=Side(style="thick", color=WHITE),
                   bottom=Side(style="thick", color=WHITE)) if bg == WHITE else
          Border(top=Side(style="thick", color=WHITE), bottom=Side(style="thick", color=WHITE)))
    merge(wp, f"C{rr}:F{rr}", txt, f=font(10, False, INK), a=al("left", "center", indent=1))

PARAMS = [
    ("Nom du projet", "Rénovation maison – Lyon 3e", None, "nom"),
    ("Adresse du chantier", "12 rue des Tilleuls, 69003 Lyon", None, "adresse"),
    ("Date de début des travaux", dt.date(2027, 2, 1), DATE, "debut"),
    ("Date de fin prévue", dt.date(2027, 6, 30), DATE, "fin"),
    ("Enveloppe matériaux DIY (TTC)", 4500, EUR2, "diy"),
]
PA = {}
for k, (lab, val, fmt, key) in enumerate(PARAMS):
    rr = 12 + k
    merge(wp, f"H{rr}:I{rr}", lab, f=font(10, True, SLATE_D), bg=SLATE_XL, a=al("left", "center", indent=1),
          b=Border(top=Side(style="thick", color=WHITE), bottom=Side(style="thick", color=WHITE)))
    cell = merge(wp, f"J{rr}:L{rr}", val, f=font(10, False, INK), bg=WHITE, a=al("left", "center", indent=1),
                 b=BOX, fmt=fmt, prot=UNLOCK)
    PA[key] = f"{P}$J${rr}"
merge(wp, "H17:L18", "L'enveloppe matériaux est ajoutée au « Budget Total Prévu » du tableau de bord. "
      "Les dates s'affichent en en-tête du tableau de bord.", f=font(9, False, INK2, i=True),
      a=al("left", "top", wrap=True, indent=1))

dv_date = DataValidation(type="date", operator="greaterThan", formula1="36526", allow_blank=True,
                         showErrorMessage=True, errorTitle="Date invalide",
                         error="Saisissez une date au format jj/mm/aaaa (ex : 01/02/2027).")
dv_pos_p = DataValidation(type="decimal", operator="greaterThanOrEqual", formula1="0", allow_blank=True,
                          showErrorMessage=True, errorTitle="Montant invalide",
                          error="Saisissez un montant positif, sans le symbole € (ex : 4500).")
wp.add_data_validation(dv_date)
wp.add_data_validation(dv_pos_p)
dv_date.add("J14:J15")
dv_pos_p.add("J16")

wp.row_dimensions[19].height = 14
section(wp, "B20:L20", "BON À SAVOIR — RÈGLES ET BONNES PRATIQUES EN FRANCE")
wp.row_dimensions[20].height = 26
TIPS = [
    ("TVA à 5,5 %", "Travaux d'amélioration de la performance énergétique (isolation, pompe à chaleur, fenêtres "
     "performantes, chaudière biomasse…) dans un logement achevé depuis plus de 2 ans, fournis et posés par une entreprise."),
    ("TVA à 10 %", "Travaux d'amélioration, de transformation, d'aménagement et d'entretien d'un logement achevé "
     "depuis plus de 2 ans (fourniture et pose par l'entreprise)."),
    ("TVA à 20 %", "Construction neuve, logement de moins de 2 ans, travaux qui augmentent la surface de plus de 10 % "
     "ou remettent le bâtiment à l'état neuf, et matériaux que vous achetez vous-même (onglet DIY)."),
    ("TVA à 0 %", "Artisan micro-entrepreneur en franchise de TVA : son devis porte la mention « TVA non applicable, "
     "art. 293 B du CGI ». Choisissez alors 0 % dans les menus."),
    ("Garantie décennale", "Assurance obligatoire pour les professionnels du bâtiment. Avant de signer, demandez "
     "l'attestation (assureur, activités couvertes, période de validité) et vérifiez qu'elle couvre bien vos travaux."),
    ("Devis & acomptes", "Exigez un devis détaillé, daté, signé « Bon pour accord ». Un acompte d'environ 30 % à la "
     "commande est l'usage ; payez la suite à l'avancement et jamais la totalité avant la fin des travaux."),
    ("Réception des travaux", "Signez un procès-verbal de réception (avec réserves si nécessaire) : il fait démarrer "
     "les garanties de parfait achèvement (1 an), biennale (2 ans) et décennale (10 ans)."),
    ("Retenue de garantie", "Si le contrat la prévoit, vous pouvez retenir jusqu'à 5 % du prix pendant 1 an, le temps "
     "que les réserves soient levées."),
    ("Aides financières", "MaPrimeRénov', CEE, éco-PTZ : vérifiez votre éligibilité et déposez vos demandes AVANT de "
     "signer les devis. Un artisan certifié RGE est en général exigé."),
    ("Imprévus", "Gardez une marge de 10 à 15 % pour les imprévus, surtout dans l'ancien (réseaux vétustes, "
     "murs hors d'équerre, découvertes lors de la démolition)."),
]
r = 21
for lab, txt in TIPS:
    lines = max(n_lines(txt, W_TIPS - 2), 1)
    wp.row_dimensions[r].height = max(22, height_for(lines))
    merge(wp, f"B{r}:C{r}", lab, f=font(10, True, SLATE_D), bg=SLATE_XL, a=al("left", "center", wrap=True, indent=1),
          b=Border(top=Side(style="thin", color=WHITE), bottom=Side(style="thin", color=WHITE)))
    merge(wp, f"D{r}:L{r}", txt, f=font(10, False, INK), a=al("left", "center", wrap=True, indent=1),
          b=Border(bottom=THIN))
    r += 1
disc = ("Informations générales données à titre indicatif : la réglementation évolue. Vérifiez toujours votre situation "
        "sur service-public.fr, impots.gouv.fr et france-renov.gouv.fr, et auprès de vos artisans.")
merge(wp, f"B{r}:L{r}", disc, f=font(9, False, INK2, i=True), a=al("left", "center", wrap=True, indent=1))
wp.row_dimensions[r].height = height_for(n_lines(disc, 180, 9), 9)
r += 1
wp.row_dimensions[r].height = 14
r += 1
section(wp, f"B{r}:L{r}", "LISTES DES MENUS DÉROULANTS — PERSONNALISABLES")
wp.row_dimensions[r].height = 26
r += 1
lst_note = ("Pour personnaliser une liste, remplacez simplement un libellé (ex. « Chambre 3 » → « Dressing ») : les menus "
            "et le tableau de bord se mettent à jour. Chaque libellé doit rester unique. Évitez de renommer les statuts : "
            "ils pilotent les couleurs automatiques.")
merge(wp, f"B{r}:L{r}", lst_note, f=font(9.5, False, INK2, i=True), a=al("left", "center", wrap=True, indent=1))
wp.row_dimensions[r].height = height_for(n_lines(lst_note, 180, 9.5), 9.5)
r += 1
HDR_LISTS = r
for col, txt in (("B", "#"), ("C", "Pièces de la maison"), ("D", "Corps de métier"), ("E", "Taux de TVA"),
                 ("F", "Quand l'appliquer ?"), ("H", "Statuts des travaux"), ("I", "Statuts d'achat"),
                 ("J", "Marge de sécurité"), ("K", "Unités"), ("L", "Oui / Non")):
    c_ = wp[f"{col}{r}"]
    c_.value = txt
    style(c_, f=font(10, True, WHITE), bg=SLATE, a=al("center", "center", wrap=True), b=BOX)
wp.row_dimensions[r].height = 30
r += 1
L0 = r  # première ligne des listes

PIECES = ["Entrée", "Salon / Séjour", "Salle à manger", "Cuisine", "Chambre 1", "Chambre 2", "Chambre 3",
          "Salle de bain", "Salle d'eau", "WC", "Bureau", "Buanderie / Cellier", "Couloir / Escalier",
          "Combles / Grenier", "Garage", "Cave / Sous-sol", "Façade / Toiture", "Extérieur / Jardin",
          "Toute la maison", "Autre"]
CORPS = ["Démolition / Dépose", "Maçonnerie / Gros œuvre", "Couverture / Charpente / Zinguerie",
         "Façade / Ravalement", "Menuiseries extérieures", "Plâtrerie / Isolation / Cloisons", "Électricité",
         "Plomberie / Sanitaire", "Chauffage / Climatisation / VMC", "Menuiserie intérieure",
         "Carrelage / Faïence", "Revêtements de sol", "Peinture / Revêtements muraux",
         "Cuisine (fourniture & pose)", "Salle de bain (fourniture & pose)", "Serrurerie / Métallerie",
         "Architecte / Maîtrise d'œuvre", "Diagnostics / Bureau d'études", "Nettoyage / Évacuation gravats",
         "Autre"]
TVA = [(0.055, "Rénovation énergétique d'un logement de plus de 2 ans"),
       (0.10, "Amélioration, aménagement, entretien (logement de plus de 2 ans)"),
       (0.20, "Neuf, logement de moins de 2 ans, agrandissement, matériaux achetés seul"),
       (0.0, "Artisan non assujetti à la TVA (art. 293 B du CGI)")]
STATUTS = [("À chiffrer", NEUT_F, NEUT_T), ("Devis validé", INFO_F, INFO_T),
           ("En cours", WARN_F, WARN_T), ("Terminé", GOOD_F, GOOD_T)]
ACHATS = [("À acheter", WARN_F, WARN_T), ("Commandé", INFO_F, INFO_T), ("Livré", GOOD_F, GOOD_T)]
MARGES = [0, 0.05, 0.10, 0.15]
UNITES = ["m²", "m linéaire", "m³", "litre", "kg", "pièce", "rouleau", "sac", "pot", "carton", "lot"]
OUINON = ["Oui", "Non"]

for k in range(20):
    rr = L0 + k
    base = WHITE if k % 2 == 0 else STRIPE
    style(wp.cell(rr, 2, k + 1), f=font(9, False, MUTED), bg=base, a=al("center"), b=BOX)
    style(wp.cell(rr, 3, PIECES[k]), f=font(10), bg=base, a=al("left", indent=1), b=BOX, prot=UNLOCK)
    style(wp.cell(rr, 4, CORPS[k]), f=font(10), bg=base, a=al("left", indent=1), b=BOX, prot=UNLOCK)
    wp.row_dimensions[rr].height = 20
for k, (rate, use) in enumerate(TVA):
    rr = L0 + k
    style(wp.cell(rr, 5, rate), f=font(10, True, SLATE_D), bg=SLATE_XL, a=al("center"), b=BOX, fmt=PCT_TVA)
    style(wp.cell(rr, 6, use), f=font(9.5, False, INK2), bg=SLATE_XL, a=al("left", "center", wrap=True, indent=1), b=BOX)
    wp.row_dimensions[rr].height = max(20, height_for(n_lines(use, 48, 9.5), 9.5))
for k, (lab, bg, tx) in enumerate(STATUTS):
    style(wp.cell(L0 + k, 8, lab), f=font(10, True, tx), bg=bg, a=al("center"), b=BOX)
for k, (lab, bg, tx) in enumerate(ACHATS):
    style(wp.cell(L0 + k, 9, lab), f=font(10, True, tx), bg=bg, a=al("center"), b=BOX)
for k, v in enumerate(MARGES):
    style(wp.cell(L0 + k, 10, v), f=font(10), a=al("center"), b=BOX, fmt=PCT0)
for k, v in enumerate(UNITES):
    style(wp.cell(L0 + k, 11, v), f=font(10), a=al("center"), b=BOX, prot=UNLOCK)
for k, v in enumerate(OUINON):
    style(wp.cell(L0 + k, 12, v), f=font(10), a=al("center"), b=BOX)


def rng_abs(col, r1, r2, sheet=P):
    return f"{sheet}${col}${r1}:${col}${r2}"


LST = {
    "pieces": rng_abs("C", L0, L0 + 19),
    "corps": rng_abs("D", L0, L0 + 19),
    "tva": rng_abs("E", L0, L0 + 3),
    "statut": rng_abs("H", L0, L0 + 3),
    "achat": rng_abs("I", L0, L0 + 2),
    "marge": rng_abs("J", L0, L0 + 3),
    "unite": rng_abs("K", L0, L0 + len(UNITES) - 1),
    "ouinon": rng_abs("L", L0, L0 + 1),
}
ST = {lab: f"{P}$H${L0 + k}" for k, (lab, _, _) in enumerate(STATUTS)}
AC = {lab: f"{P}$I${L0 + k}" for k, (lab, _, _) in enumerate(ACHATS)}
PIECE_CELL = [f"{P}$C${L0 + k}" for k in range(20)]
CORPS_CELL = [f"{P}$D${L0 + k}" for k in range(20)]
page_setup(wp, landscape=False)


def dv_list(sheet, src, title, msg):
    dv = DataValidation(type="list", formula1=src, allow_blank=True, showErrorMessage=True,
                        errorTitle=title, error=msg)
    sheet.add_data_validation(dv)
    return dv


def dv_amount(sheet):
    dv = DataValidation(type="decimal", operator="greaterThanOrEqual", formula1="0", allow_blank=True,
                        showErrorMessage=True, errorTitle="Montant invalide",
                        error="Saisissez un nombre positif, sans le symbole € (ex : 1250,50).")
    sheet.add_data_validation(dv)
    return dv


def header_row(sheet, row, headers, calc_cols, height=40):
    for col, txt in headers.items():
        c_ = sheet[f"{col}{row}"]
        c_.value = txt
        style(c_, f=font(10, True, WHITE), bg=SAGE if col in calc_cols else SLATE,
              a=al("center", "center", wrap=True), b=Border(left=Side(style="thin", color=WHITE),
                                                            right=Side(style="thin", color=WHITE)))
    sheet.row_dimensions[row].height = height


def legend_line(extra):
    return rich(("□ ", 10, True, SLATE), ("Saisie libre      ", 9.5, False, INK2),
                ("■ ", 11, True, "9DB8A5"), ("Calcul automatique — ne pas effacer      ", 9.5, False, INK2),
                ("▼ ", 9, True, SLATE), ("Menu déroulant      ", 9.5, False, INK2),
                (extra, 9.5, False, INK2, True))


def title_bar(sheet, rng, title, subtitle):
    c_ = merge(sheet, rng, None, bg=SLATE_D, a=al("left", "center", indent=1))
    c_.value = rich((title, 18, True, WHITE), ("     " + subtitle, 10.5, False, "C9D6E2", True))


# ==========================================================================
# 4. SUIVI CHANTIER & PAIEMENTS
# ==========================================================================
widths(ws, {"A": 9.5, "B": 19, "C": 30, "D": 46, "E": 22, "F": 14, "G": 14, "H": 13.5, "I": 13,
            "J": 13, "K": 13, "L": 13.5, "M": 13.5, "N": 15})
S_FIRST, S_LAST = 5, 4 + N_ROWS
title_bar(ws, "A1:N1", "SUIVI CHANTIER & PAIEMENTS",
          "Le cœur de votre projet : une ligne par poste de travaux, du devis au solde.")
ws.row_dimensions[1].height = 36
c_ = merge(ws, "A2:N2", None, a=al("left", "center", indent=1), bg=SLATE_XL)
c_.value = legend_line("|   Écart : rouge = dépassement, vert = économie   |   Reste à payer orange = "
                       "poste terminé avec solde dû")
ws.row_dimensions[2].height = 22

S_HDR = {"A": "N° Poste", "B": "Pièce ▼", "C": "Corps de métier ▼", "D": "Description des travaux",
         "E": "Entreprise choisie", "F": "Budget Initial TTC", "G": "Devis Final TTC", "H": "Écart (€)",
         "I": "Acompte 1 versé (€)", "J": "Acompte 2 versé (€)", "K": "Solde versé (€)", "L": "Total Payé",
         "M": "Reste à Payer", "N": "Statut ▼"}
S_CALC = {"A", "H", "L", "M"}
header_row(ws, 4, S_HDR, S_CALC)
note(ws["F4"], "Votre estimation de départ, TTC. Pensez à garder 10 à 15 % pour les imprévus.")
note(ws["G4"], "Montant TTC du devis signé (après négociation). Laissez vide tant que le devis n'est pas signé.")
note(ws["H4"], "Calcul : Devis Final – Budget Initial.\nRouge = dépassement, vert = économie.")
note(ws["L4"], "Calcul : Acompte 1 + Acompte 2 + Solde.")
note(ws["M4"], "Calcul : Devis Final – Total Payé.\nOrange = poste terminé mais solde non réglé "
               "(ex. retenue de garantie de 5 %).", h=120)
note(ws["N4"], "À chiffrer → Devis validé → En cours → Terminé.", h=70)

# Ligne de totaux (en haut, toujours visible)
rS = f"{S_FIRST}:{S_LAST}"
TOT_BG = "DCE4EC"
c_ = merge(ws, "A3:E3", f'="TOTAUX DU CHANTIER  —  "&COUNT(A{S_FIRST}:A{S_LAST})&" poste(s)"',
           f=font(11, True, SLATE_D), bg=TOT_BG, a=al("left", "center", indent=1),
           b=Border(top=Side(style="medium", color=SLATE), bottom=Side(style="medium", color=SLATE)))
for col in "FGHIJKLM":
    fmt = EUR2_SIGNED if col == "H" else EUR2
    style(ws[f"{col}3"], f=font(10.5, True, SLATE_D), bg=TOT_BG, a=al("right"), fmt=fmt,
          b=Border(top=Side(style="medium", color=SLATE), bottom=Side(style="medium", color=SLATE)))
    ws[f"{col}3"].value = f"=SUM({col}{S_FIRST}:{col}{S_LAST})"
ws["N3"].value = f'=COUNTIF(N{S_FIRST}:N{S_LAST},{ST["Terminé"]})&" terminé(s)"'
style(ws["N3"], f=font(10, True, GOOD_T), bg=TOT_BG, a=al("center"),
      b=Border(top=Side(style="medium", color=SLATE), bottom=Side(style="medium", color=SLATE)))
ws.row_dimensions[3].height = 28

S_EX = [
    ("Toute la maison", "Démolition / Dépose",
     "Dépose des cloisons, de l'ancien carrelage et des sanitaires + évacuation des gravats",
     "SARL Batidémol", 4500, 4980, 1494, None, 3237, "Terminé"),
    ("Toute la maison", "Électricité", "Mise aux normes NF C 15-100 complète, nouveau tableau électrique",
     "Élec'Pro Services", 9500, 10450, 3135, 4180, None, "En cours"),
    ("Combles / Grenier", "Plâtrerie / Isolation / Cloisons",
     "Isolation des combles perdus, laine soufflée 32 cm (TVA 5,5 %)", "IsolTherm 69", 3800, 3376,
     1012.80, None, 2363.20, "Terminé"),
    ("Toute la maison", "Chauffage / Climatisation / VMC",
     "Pompe à chaleur air/eau 8 kW + radiateurs basse température (TVA 5,5 %)", "Thermi'Confort",
     13500, 14245, 4273.50, None, None, "Devis validé"),
    ("Toute la maison", "Menuiseries extérieures",
     "Remplacement de 6 fenêtres PVC double vitrage Uw 1,3 (TVA 5,5 %)", "Menuiseries Durand",
     7800, 8229, 2468.70, None, None, "Devis validé"),
    ("Cuisine", "Plomberie / Sanitaire", "Alimentations et évacuations de la cuisine, déplacement de l'évier",
     "Plomberie Martin", 2200, 2090, 627, None, None, "En cours"),
    ("Cuisine", "Cuisine (fourniture & pose)",
     "Cuisine équipée 4,2 m linéaires, plan de travail quartz, électroménager encastrable",
     "Cuisines Lacroix", 14000, 13490, 4047, 4047, None, "En cours"),
    ("Salle de bain", "Salle de bain (fourniture & pose)",
     "Douche à l'italienne, meuble double vasque, WC suspendu", "Les Bains du Rhône",
     11000, 12650, 3795, None, None, "Devis validé"),
    ("Salle d'eau", "Carrelage / Faïence", "Faïence murale et carrelage de sol, 14 m²", "Carrelage Bonnet",
     1900, 2140, 642, None, None, "En cours"),
    ("Salon / Séjour", "Revêtements de sol",
     "Pose flottante de parquet contrecollé, 38 m² (parquet acheté en direct : voir onglet DIY)", "Sol & Déco",
     2500, 2280, 684, None, None, "Devis validé"),
    ("Toute la maison", "Diagnostics / Bureau d'études", "Audit énergétique + repérage amiante avant travaux",
     "Diag Immo Conseil", 900, 850, None, None, 850, "Terminé"),
    ("Toute la maison", "Peinture / Revêtements muraux", "Peinture murs et plafonds, 2 couches, environ 240 m²",
     None, 6000, None, None, None, None, "À chiffrer"),
    ("Chambre 1", "Menuiserie intérieure", "Placard sur mesure à portes coulissantes",
     None, 1800, None, None, None, None, "À chiffrer"),
    ("Extérieur / Jardin", "Maçonnerie / Gros œuvre", "Création d'une terrasse en béton de 20 m²",
     None, 3500, None, None, None, None, "À chiffrer"),
]
INPUT_COLS_S = ["B", "C", "D", "E", "F", "G", "I", "J", "K", "N"]
for i in range(N_ROWS):
    rr = S_FIRST + i
    for col in "ABCDEFGHIJKLMN":
        calc = col in S_CALC
        c_ = ws[f"{col}{rr}"]
        style(c_, f=font(10, col == "A", SAGE_INK if calc else INK), bg=SAGE_L if calc else None, b=BOX,
              prot=LOCK if calc else UNLOCK)
        if col in "FGHIJKLM":
            c_.number_format = EUR2_SIGNED if col == "H" else EUR2
            c_.alignment = al("right")
        elif col in "AN":
            c_.alignment = al("center")
        elif col == "D":
            c_.alignment = al("left", "center", wrap=True)
        else:
            c_.alignment = al("left", "center", wrap=True)
    ws[f"A{rr}"].value = f'=IF(COUNTA(B{rr}:G{rr},I{rr}:K{rr},N{rr})=0,"",ROW()-{S_FIRST - 1})'
    ws[f"A{rr}"].number_format = "00"
    ws[f"H{rr}"].value = f'=IF(ISNUMBER(G{rr}),G{rr}-N(F{rr}),"")'
    ws[f"L{rr}"].value = f'=IF(AND(COUNT(I{rr}:K{rr})=0,NOT(ISNUMBER(G{rr}))),"",SUM(I{rr}:K{rr}))'
    ws[f"M{rr}"].value = f'=IF(ISNUMBER(G{rr}),G{rr}-SUM(I{rr}:K{rr}),"")'
    if i < len(S_EX):
        ex = S_EX[i]
        for col, v in zip(["B", "C", "D", "E", "F", "G", "I", "J", "K", "N"], ex):
            if v is not None:
                ws[f"{col}{rr}"].value = v
        lines = max(n_lines(ex[2], 46 - 1), n_lines(ex[1], 30 - 1), n_lines(ex[3] or "", 22 - 1))
        if lines > 1:
            ws.row_dimensions[rr].height = height_for(lines)

dl = dv_list(ws, LST["pieces"], "Pièce inconnue",
             "Choisissez une pièce dans la liste. Pour en ajouter une, modifiez la liste dans l'onglet "
             "« Mode d'emploi & Paramètres ».")
dl.add(f"B{S_FIRST}:B{S_LAST}")
dl = dv_list(ws, LST["corps"], "Corps de métier inconnu",
             "Choisissez un corps de métier dans la liste (modifiable dans l'onglet « Mode d'emploi & Paramètres »).")
dl.add(f"C{S_FIRST}:C{S_LAST}")
dl = dv_list(ws, LST["statut"], "Statut inconnu", "Choisissez : À chiffrer, Devis validé, En cours ou Terminé.")
dl.add(f"N{S_FIRST}:N{S_LAST}")
da = dv_amount(ws)
for col in "FGIJK":
    da.add(f"{col}{S_FIRST}:{col}{S_LAST}")

# Mises en forme conditionnelles (ordre = priorité)
for lab, bg, tx in STATUTS:
    ws.conditional_formatting.add(f"N{S_FIRST}:N{S_LAST}",
                                  CellIsRule(operator="equal", formula=[f'"{lab}"'], fill=fill(bg),
                                             font=Font(name=FONT, bold=True, color=tx)))
ws.conditional_formatting.add(f"M{S_FIRST}:M{S_LAST}", FormulaRule(
    formula=[f'AND(ISNUMBER(M{S_FIRST}),M{S_FIRST}<0)'], fill=fill(BAD_F), font=Font(color=BAD_T, bold=True)))
ws.conditional_formatting.add(f"M{S_FIRST}:M{S_LAST}", FormulaRule(
    formula=[f'AND(ISNUMBER(M{S_FIRST}),M{S_FIRST}>0,$N{S_FIRST}="Terminé")'], fill=fill(WARN_F),
    font=Font(color=WARN_T, bold=True)))
ws.conditional_formatting.add(f"H{S_FIRST}:H{S_LAST}", FormulaRule(
    formula=[f'AND(ISNUMBER(H{S_FIRST}),H{S_FIRST}>0)'], font=Font(color=BAD_T, bold=True)))
ws.conditional_formatting.add(f"H{S_FIRST}:H{S_LAST}", FormulaRule(
    formula=[f'AND(ISNUMBER(H{S_FIRST}),H{S_FIRST}<0)'], font=Font(color=GOOD_T, bold=True)))
ws.conditional_formatting.add("H3", FormulaRule(formula=['H3>0'], fill=fill(BAD_F), font=Font(color=BAD_T)))
ws.conditional_formatting.add("H3", FormulaRule(formula=['H3<0'], fill=fill(GOOD_F), font=Font(color=GOOD_T)))
ws.conditional_formatting.add(
    f"B{S_FIRST}:G{S_LAST} I{S_FIRST}:K{S_LAST} N{S_FIRST}:N{S_LAST}",
    FormulaRule(formula=['MOD(ROW(),2)=0'], fill=fill(STRIPE)))
ws.conditional_formatting.add(
    f"A{S_FIRST}:A{S_LAST} H{S_FIRST}:H{S_LAST} L{S_FIRST}:M{S_LAST}",
    FormulaRule(formula=['MOD(ROW(),2)=0'], fill=fill(SAGE_STRIPE)))

ws.sheet_format.defaultRowHeight = 20
ws.sheet_format.customHeight = True
ws.freeze_panes = "D5"
ws.auto_filter.ref = f"A4:N{S_LAST}"
page_setup(ws, title_rows="1:4")

S_ = lambda col: f"{S}${col}${S_FIRST}:${col}${S_LAST}"  # noqa: E731

# ==========================================================================
# 5. ACHATS MATÉRIAUX (DIY)
# ==========================================================================
widths(wm, {"A": 38, "B": 19, "C": 24, "D": 13, "E": 12, "F": 12, "G": 13, "H": 13.5, "I": 14.5,
            "J": 14, "K": 3, "L": 34, "M": 16})
M_FIRST, M_LAST = 5, 4 + N_ROWS
title_bar(wm, "A1:J1", "ACHATS MATÉRIAUX (DIY)",
          "Les matériaux et l'outillage que vous achetez vous-même (TVA 20 %).")
wm.row_dimensions[1].height = 36
c_ = merge(wm, "A2:J2", None, a=al("left", "center", indent=1), bg=SLATE_XL)
c_.value = legend_line("|   Coût calculé sur la quantité à commander (marge incluse)")
wm.row_dimensions[2].height = 22
M_HDR = {"A": "Article", "B": "Pièce ▼", "C": "Magasin / Fournisseur", "D": "Quantité nette nécessaire",
         "E": "Unité ▼", "F": "Marge de sécurité ▼", "G": "Quantité à commander (arrondie)",
         "H": "Prix unitaire TTC", "I": "Coût Total TTC", "J": "Statut achat ▼"}
M_CALC = {"G", "I"}
header_row(wm, 4, M_HDR, M_CALC, height=42)
note(wm["D4"], "Quantité réellement nécessaire, mesurée (ex. surface de la pièce en m²).")
note(wm["F4"], "Repères : 5 % peinture, papier peint ; 10 % carrelage et parquet en pose droite ; "
               "15 % pose en diagonale, à chevrons ou grands formats.", h=120)
note(wm["G4"], "Calcul : ARRONDI.SUP(Quantité nette × (1 + marge) ; 0)\n→ toujours arrondi à l'unité supérieure.",
     h=100)
note(wm["I4"], "Calcul : Quantité à commander × Prix unitaire TTC.")
note(wm["J4"], "« Commandé » et « Livré » sont comptés comme déjà payés dans le tableau de bord.", h=90)

c_ = merge(wm, "A3:H3", f'="TOTAL DES ACHATS MATÉRIAUX  —  "&COUNTA(A{M_FIRST}:A{M_LAST})&" article(s)"',
           f=font(11, True, SLATE_D), bg=TOT_BG, a=al("left", "center", indent=1),
           b=Border(top=Side(style="medium", color=SLATE), bottom=Side(style="medium", color=SLATE)))
wm["I3"].value = f"=SUM(I{M_FIRST}:I{M_LAST})"
style(wm["I3"], f=font(10.5, True, SLATE_D), bg=TOT_BG, a=al("right"), fmt=EUR2,
      b=Border(top=Side(style="medium", color=SLATE), bottom=Side(style="medium", color=SLATE)))
wm["J3"].value = f'=COUNTIF(J{M_FIRST}:J{M_LAST},{AC["Livré"]})&" livré(s)"'
style(wm["J3"], f=font(10, True, GOOD_T), bg=TOT_BG, a=al("center"),
      b=Border(top=Side(style="medium", color=SLATE), bottom=Side(style="medium", color=SLATE)))
wm.row_dimensions[3].height = 28

M_EX = [
    ("Parquet contrecollé chêne 14 mm", "Salon / Séjour", "Spécialiste sols", 38, "m²", 0.10, 42.90, "Livré"),
    ("Sous-couche acoustique pour parquet", "Salon / Séjour", "Magasin de bricolage", 38, "m²", 0.05, 4.50, "Livré"),
    ("Plinthes chêne 70 mm (barre de 2,40 m)", "Salon / Séjour", "Magasin de bricolage", 11, "pièce", 0.10, 12.90,
     "Commandé"),
    ("Peinture murs blanc mat (pot de 10 L)", "Toute la maison", "Magasin de peinture", 9, "pot", 0.10, 64.90,
     "À acheter"),
    ("Peinture plafond blanc (pot de 10 L)", "Toute la maison", "Magasin de peinture", 4, "pot", 0, 49.90,
     "À acheter"),
    ("Carrelage sol grès cérame 60×60", "Cuisine", "Spécialiste carrelage", 16.5, "m²", 0.10, 34.90, "Commandé"),
    ("Mortier-colle C2 (sac de 25 kg)", "Cuisine", "Négoce de matériaux", 5, "sac", 0, 18.50, "Commandé"),
    ("Papier peint intissé (rouleau de 10 m)", "Chambre 1", "Magasin de décoration", 6, "rouleau", 0.15, 29.90,
     "À acheter"),
    ("Outillage : ponceuse, rouleaux, bâches, adhésif", "Toute la maison", "Magasin de bricolage", 1, "lot", 0,
     185, "Livré"),
    ("Spots LED encastrables", "Cuisine", "Site en ligne", 8, "pièce", 0, 24.90, "À acheter"),
]
for i in range(N_ROWS):
    rr = M_FIRST + i
    for col in "ABCDEFGHIJ":
        calc = col in M_CALC
        c_ = wm[f"{col}{rr}"]
        style(c_, f=font(10, False, SAGE_INK if calc else INK), bg=SAGE_L if calc else None, b=BOX,
              prot=LOCK if calc else UNLOCK)
        if col in "HI":
            c_.number_format = EUR2
            c_.alignment = al("right")
        elif col in "DG":
            c_.number_format = "General" if col == "D" else "#,##0"
            c_.alignment = al("center")
        elif col == "F":
            c_.number_format = PCT0
            c_.alignment = al("center")
        elif col in "EJ":
            c_.alignment = al("center")
        else:
            c_.alignment = al("left", "center", wrap=True)
    wm[f"G{rr}"].value = f'=IF(ISNUMBER(D{rr}),ROUNDUP(ROUND(D{rr}*(1+N(F{rr})),6),0),"")'
    wm[f"I{rr}"].value = f'=IF(AND(ISNUMBER(G{rr}),ISNUMBER(H{rr})),ROUND(G{rr}*H{rr},2),"")'
    if i < len(M_EX):
        ex = M_EX[i]
        for col, v in zip(["A", "B", "C", "D", "E", "F", "H", "J"], ex):
            wm[f"{col}{rr}"].value = v
        lines = max(n_lines(ex[0], 38 - 1), n_lines(ex[2], 24 - 1))
        if lines > 1:
            wm.row_dimensions[rr].height = height_for(lines)

dl = dv_list(wm, LST["pieces"], "Pièce inconnue", "Choisissez une pièce dans la liste.")
dl.add(f"B{M_FIRST}:B{M_LAST}")
dl = dv_list(wm, LST["unite"], "Unité inconnue",
             "Choisissez une unité dans la liste (modifiable dans l'onglet « Mode d'emploi & Paramètres »).")
dl.add(f"E{M_FIRST}:E{M_LAST}")
dl = dv_list(wm, LST["marge"], "Marge invalide", "Choisissez une marge : 0 %, 5 %, 10 % ou 15 %.")
dl.add(f"F{M_FIRST}:F{M_LAST}")
dl = dv_list(wm, LST["achat"], "Statut inconnu", "Choisissez : À acheter, Commandé ou Livré.")
dl.add(f"J{M_FIRST}:J{M_LAST}")
da = dv_amount(wm)
da.add(f"D{M_FIRST}:D{M_LAST}")
da.add(f"H{M_FIRST}:H{M_LAST}")

for lab, bg, tx in ACHATS:
    wm.conditional_formatting.add(f"J{M_FIRST}:J{M_LAST}",
                                  CellIsRule(operator="equal", formula=[f'"{lab}"'], fill=fill(bg),
                                             font=Font(name=FONT, bold=True, color=tx)))
wm.conditional_formatting.add(f"A{M_FIRST}:F{M_LAST} H{M_FIRST}:H{M_LAST} J{M_FIRST}:J{M_LAST}",
                              FormulaRule(formula=['MOD(ROW(),2)=0'], fill=fill(STRIPE)))
wm.conditional_formatting.add(f"G{M_FIRST}:G{M_LAST} I{M_FIRST}:I{M_LAST}",
                              FormulaRule(formula=['MOD(ROW(),2)=0'], fill=fill(SAGE_STRIPE)))

# Encadré de synthèse matériaux
M_ = lambda col: f"{M}${col}${M_FIRST}:${col}${M_LAST}"  # noqa: E731
merge(wm, "L4:M4", "SYNTHÈSE MATÉRIAUX", f=font(10, True, WHITE), bg=SAGE, a=al("center", "center"))
DIY_PAID_LOCAL = (f'SUMIF($J${M_FIRST}:$J${M_LAST},{AC["Commandé"]},$I${M_FIRST}:$I${M_LAST})'
                  f'+SUMIF($J${M_FIRST}:$J${M_LAST},{AC["Livré"]},$I${M_FIRST}:$I${M_LAST})')
SYN = [
    ("Enveloppe prévue (Paramètres)", f"={PA['diy']}", EUR2),
    ("Total de la liste", "=I3", EUR2),
    ("Déjà payé (Commandé + Livré)", "=" + DIY_PAID_LOCAL, EUR2),
    ("Reste à acheter", "=M6-M7", EUR2),
    ("Écart vs enveloppe", "=M6-M5", EUR2_SIGNED),
]
for k, (lab, f_, fmt) in enumerate(SYN):
    rr = 5 + k
    style(wm[f"L{rr}"], f=font(10, k == 4, INK), bg=SLATE_XL, a=al("left", "center", indent=1), b=BOX)
    wm[f"L{rr}"].value = lab
    style(wm[f"M{rr}"], f=font(10, True, SAGE_INK), bg=SAGE_L, a=al("right"), b=BOX, fmt=fmt)
    wm[f"M{rr}"].value = f_
wm.conditional_formatting.add("M9", FormulaRule(formula=['M9>0'], fill=fill(BAD_F), font=Font(color=BAD_T)))
wm.conditional_formatting.add("M9", FormulaRule(formula=['M9<=0'], fill=fill(GOOD_F), font=Font(color=GOOD_T)))
tip = ("Astuce : achetez tout le carrelage ou le parquet dans le même lot de fabrication (même n° de bain) : "
       "c'est la raison d'être de la marge de sécurité.")
merge(wm, "L11:M14", tip, f=font(9, False, INK2, i=True), a=al("left", "top", wrap=True, indent=1))
wm.sheet_format.defaultRowHeight = 20
wm.sheet_format.customHeight = True
wm.freeze_panes = "B5"
wm.auto_filter.ref = f"A4:J{M_LAST}"
page_setup(wm, title_rows="1:4")

# ==========================================================================
# 3. COMPARATEUR DE DEVIS
# ==========================================================================
widths(wc, {"A": 26, "B": 26, "C": 14, "D": 12.5, "E": 14, "F": 15, "G": 15, "H": 50, "I": 18})
title_bar(wc, "A1:I1", "COMPARATEUR DE DEVIS", "Jusqu'à 3 devis côte à côte pour un même poste de travaux.")
wc.row_dimensions[1].height = 36
c_ = merge(wc, "A2:I2", None, a=al("left", "center", indent=1), bg=SLATE_XL)
c_.value = legend_line("|   Ligne verte = devis le moins cher TTC du poste   |   « Non » en rouge = garantie à vérifier")
wc.row_dimensions[2].height = 22
info = ("Le moins cher n'est pas toujours le meilleur : comparez aussi le contenu détaillé des prestations, "
        "les délais, les références et l'attestation d'assurance décennale. Reportez ensuite le devis retenu "
        "dans l'onglet « Suivi Chantier & Paiements ».")
merge(wc, "A3:I3", info, f=font(9.5, False, INK2, i=True), a=al("left", "center", wrap=True, indent=1))
wc.row_dimensions[3].height = height_for(n_lines(info, 185, 9.5), 9.5)
C_HDR = {"A": "Poste", "B": "Artisan", "C": "Montant HT", "D": "Taux TVA ▼", "E": "Montant TTC",
         "F": "Délai annoncé", "G": "Garantie décennale vérifiée ▼", "H": "Note / Commentaire",
         "I": "Écart vs le moins cher"}
header_row(wc, 4, C_HDR, {"E", "I"}, height=42)
note(wc["E4"], "Calcul : Montant HT × (1 + Taux TVA).")
note(wc["G4"], "Demandez l'attestation d'assurance décennale : nom de l'assureur, activités couvertes, "
               "période de validité.", h=100)
note(wc["I4"], "Surcoût TTC par rapport au devis le moins cher du même poste.")

C_EX = [
    ("Salle de bain complète (douche à l'italienne)", [
        ("Les Bains du Rhône", 11500, 0.10, "6 semaines", "Oui", "Prestation complète, receveur extra-plat, bon contact"),
        ("Sanitaire Express", 10200, 0.10, "4 semaines", "Non", "Attestation décennale non fournie : à réclamer avant toute signature"),
        ("Atelier Dubois Rénovation", 12300, 0.10, "8 semaines", "Oui", "Haut de gamme, carrelage grand format inclus"),
    ]),
    ("Isolation des combles perdus", [
        ("IsolTherm 69", 3200, 0.055, "2 semaines", "Oui", "Artisan RGE, laine soufflée 32 cm (R ≥ 7)"),
        ("Éco Combles", 3450, 0.055, "3 semaines", "Oui", "Artisan RGE, rehausse de trappe incluse"),
        ("Confort Habitat", 3600, 0.055, "5 semaines", "Oui", "Pare-vapeur inclus"),
    ]),
    ("Remplacement de 6 fenêtres", [
        ("Menuiseries Durand", 7800, 0.055, "6 semaines", "Oui", "PVC Uw 1,3 : éligible au taux de 5,5 %"),
        ("France Fenêtres Pro", 7150, 0.10, "12 semaines", "Oui", "Performance thermique moindre (TVA 10 %), délai long"),
        ("Alu & Bois Concept", 9800, 0.055, "8 semaines", "Oui", "Aluminium, très esthétique"),
    ]),
]
N_BLOCKS = 10
C_FIRST = 5
dl_tva = dv_list(wc, LST["tva"], "Taux de TVA invalide", "Choisissez un taux : 5,5 %, 10 %, 20 % ou 0 %.")
dl_on = dv_list(wc, LST["ouinon"], "Valeur invalide", "Choisissez Oui ou Non.")
da = dv_amount(wc)
for b_ in range(N_BLOCKS):
    r0 = C_FIRST + 4 * b_
    r2 = r0 + 2
    ex = C_EX[b_] if b_ < len(C_EX) else None
    merge(wc, f"A{r0}:A{r2}", ex[0] if ex else None, f=font(10.5, True, SLATE_D), bg=WHITE,
          a=al("left", "center", wrap=True, indent=1), b=BOX, prot=UNLOCK)
    for j in range(3):
        rr = r0 + j
        wc.row_dimensions[rr].height = 22
        for col in "BCDEFGHI":
            calc = col in "EI"
            c_ = wc[f"{col}{rr}"]
            style(c_, f=font(10, False, SAGE_INK if calc else INK), bg=SAGE_L if calc else WHITE, b=BOX,
                  prot=LOCK if calc else UNLOCK)
            if col in "CEI":
                c_.number_format = CHEAPEST if col == "I" else EUR2
                c_.alignment = al("right")
            elif col == "D":
                c_.number_format = PCT_TVA
                c_.alignment = al("center")
            elif col in "FG":
                c_.alignment = al("center", "center", wrap=True)
            else:
                c_.alignment = al("left", "center", wrap=True)
        wc[f"E{rr}"].value = f'=IF(AND(ISNUMBER(C{rr}),ISNUMBER(D{rr})),ROUND(C{rr}*(1+D{rr}),2),"")'
        wc[f"I{rr}"].value = f'=IF(ISNUMBER(E{rr}),E{rr}-MIN($E${r0}:$E${r2}),"")'
        if ex:
            nm, ht, tva, delai, dec, com = ex[1][j]
            for col, v in zip("BCDFGH", (nm, ht, tva, delai, dec, com)):
                wc[f"{col}{rr}"].value = v
            lines = max(n_lines(com, 50 - 1), n_lines(nm, 26 - 1))
            if lines > 1:
                wc.row_dimensions[rr].height = height_for(lines)
    if ex:
        lines_a = n_lines(ex[0], 26 - 2, 10.5, True)
        total_h = sum(wc.row_dimensions[r0 + j].height for j in range(3))
        need = height_for(lines_a, 10.5)
        if need > total_h:
            wc.row_dimensions[r0].height += need - total_h
    wc.row_dimensions[r2 + 1].height = 9
    dl_tva.add(f"D{r0}:D{r2}")
    dl_on.add(f"G{r0}:G{r2}")
    da.add(f"C{r0}:C{r2}")
C_LAST = C_FIRST + 4 * N_BLOCKS - 2
wc.conditional_formatting.add(f"G{C_FIRST}:G{C_LAST}", CellIsRule(
    operator="equal", formula=['"Non"'], fill=fill(BAD_F), font=Font(name=FONT, bold=True, color=BAD_T)))
for b_ in range(N_BLOCKS):
    r0 = C_FIRST + 4 * b_
    r2 = r0 + 2
    wc.conditional_formatting.add(f"B{r0}:I{r2}", FormulaRule(
        formula=[f'AND(ISNUMBER($E{r0}),$E{r0}=MIN($E${r0}:$E${r2}))'], fill=fill(GOOD_F),
        font=Font(bold=True, color=GOOD_T)))
wc.freeze_panes = "A5"
page_setup(wc, title_rows="1:4")

# ==========================================================================
# 2. TABLEAU DE BORD
# ==========================================================================
widths(wd, {"A": 2.5, "B": 30, "C": 13.5, "D": 13.5, "E": 13.5, "F": 13.5, "G": 13.5, "H": 13.5,
            "I": 7, "J": 3, "K": 5, "L": 30, "M": 13.5, "N": 13.5, "O": 13.5, "P": 13.5, "Q": 2.5})
wd.sheet_view.zoomScale = 85

SUM_BUD = f"SUM({S_('F')})"
SUM_DEV = f"SUM({S_('G')})"
SUM_ECA = f"SUM({S_('H')})"
SUM_PAY = f"SUM({S_('L')})"
SUM_RES = f"SUM({S_('M')})"
SUM_DIY = f"SUM({M_('I')})"
DIY_PAID = (f"(SUMIF({M_('J')},{AC['Commandé']},{M_('I')})+SUMIF({M_('J')},{AC['Livré']},{M_('I')}))")

c_ = merge(wd, "B1:P1", None, bg=SLATE_D, a=al("left", "center", indent=1))
c_.value = rich(("TABLEAU DE BORD", 20, True, WHITE),
                ("     Synthèse automatique de votre chantier : rien à saisir sur cette page", 10.5, False, "C9D6E2", True))
wd.row_dimensions[1].height = 42
merge(wd, "B2:H2", f'={PA["nom"]}&IF({PA["adresse"]}="","","  ·  "&{PA["adresse"]})',
      f=font(11, True, SLATE), bg=SLATE_XL, a=al("left", "center", indent=1))
style(wd["K2"], bg=SLATE_XL)
merge(wd, "K2:L2", "Début des travaux :", f=font(9.5, False, INK2), bg=SLATE_XL, a=al("right", "center"))
style(wd["M2"], f=font(10, True, SLATE), bg=SLATE_XL, a=al("left", "center", indent=1), fmt=DATE)
wd["M2"].value = f'=IF({PA["debut"]}="","",{PA["debut"]})'
style(wd["N2"], f=font(9.5, False, INK2), bg=SLATE_XL, a=al("right", "center"))
wd["N2"].value = "Fin prévue :"
merge(wd, "O2:P2", f'=IF({PA["fin"]}="","",{PA["fin"]})', f=font(10, True, SLATE), bg=SLATE_XL,
      a=al("left", "center", indent=1), fmt=DATE)
style(wd["I2"], bg=SLATE_XL)
style(wd["J2"], bg=SLATE_XL)
wd.row_dimensions[2].height = 24
wd.row_dimensions[3].height = 10

section(wd, "B4:H4", "INDICATEURS CLÉS")
section(wd, "K4:P4", "RÉPARTITION DES DÉPENSES PAR POSTE")
wd.row_dimensions[4].height = 24

CARD_BG = "F3F6F9"
GAP = Side(style="thick", color=WHITE)


def card(cols, r_lab, label, formula, fmt, caption, accent=SLATE):
    c1, c2 = cols
    rng = lambda rr: f"{c1}{rr}:{c2}{rr}" if c1 != c2 else None  # noqa: E731
    for rr, val, f_, a_ in ((r_lab, label, font(9, True, INK2), al("left", "center", indent=1)),
                            (r_lab + 1, formula, font(20, True, INK), al("left", "center", indent=1)),
                            (r_lab + 2, caption, font(8.5, False, INK2, i=True),
                             al("left", "top", wrap=True, indent=1))):
        top = Side(style="thick", color=accent) if rr == r_lab else None
        bdr = Border(left=GAP, right=GAP, top=top, bottom=GAP if rr == r_lab + 2 else None)
        if rng(rr):
            cell = merge(wd, rng(rr), val, f=f_, bg=CARD_BG, a=a_, b=bdr)
        else:
            cell = style(wd[f"{c1}{rr}"], f=f_, bg=CARD_BG, a=a_, b=bdr)
            cell.value = val
        if rr == r_lab + 1:
            for row in wd[f"{c1}{rr}:{c2}{rr}"]:
                for cc in row:
                    cc.number_format = fmt
    return f"{c1}{r_lab + 1}"


K_BUD = f"{SUM_BUD}+{PA['diy']}"
K_DEV = (f"SUMIF({S_('N')},{ST['Devis validé']},{S_('G')})+SUMIF({S_('N')},{ST['En cours']},{S_('G')})"
         f"+SUMIF({S_('N')},{ST['Terminé']},{S_('G')})")
K_PAY = f"{SUM_PAY}+{DIY_PAID}"
K_RES = f"{SUM_RES}+{SUM_DIY}-{DIY_PAID}"
K_PREV = f"{SUM_BUD}+{SUM_ECA}+{SUM_DIY}"

kb = card(("B", "B"), 5, "BUDGET TOTAL PRÉVU", f"={K_BUD}", EUR0_KPI,
          "Budgets initiaux des postes + enveloppe matériaux DIY")
kd = card(("C", "D"), 5, "TOTAL DEVIS VALIDÉS TTC", f"={K_DEV}", EUR0_KPI,
          "Postes « Devis validé », « En cours » et « Terminé »")
kp = card(("E", "F"), 5, "TOTAL DÉJÀ PAYÉ", f"={K_PAY}", EUR0_KPI,
          "Acomptes + soldes versés + matériaux commandés ou livrés", accent=SAGE)
kr = card(("G", "H"), 5, "RESTE À PAYER", f"={K_RES}", EUR0_KPI,
          "Sur les devis signés + matériaux restant à acheter", accent="C9A66B")
kc = card(("B", "B"), 9, "COÛT PRÉVISIONNEL FINAL", f"={K_PREV}", EUR0_KPI,
          "Devis final s'il est connu, sinon budget initial + matériaux")
ke = card(("C", "D"), 9, "ÉCART BUDGET (€)", f"={kc}-{kb}", EUR0_SIGNED_KPI,
          "Coût prévisionnel – budget prévu (négatif = économie)")
kx = card(("E", "F"), 9, "ÉCART BUDGET (%)", f"=IF({kb}=0,0,{ke}/{kb})", PCT_SIGNED,
          "Vert = dans le budget · Rouge = dépassement")
ka = card(("G", "H"), 9, "AVANCEMENT DES PAIEMENTS", f"=IF(({kp}+{kr})<=0,0,MIN(1,MAX(0,{kp}/({kp}+{kr}))))",
          PCT0, None, accent=SAGE)
wd["G11"].value = (f'=REPT("█",ROUND({ka}*20,0))&REPT("░",20-ROUND({ka}*20,0))&CHAR(10)'
                   f'&COUNTIF({S_("N")},{ST["Terminé"]})&" / "&COUNT({S_("A")})&" postes terminés"')
wd["G11"].font = font(8.5, False, SAGE_INK)
for rr, h in ((5, 18), (6, 36), (7, 30), (8, 6), (9, 18), (10, 36), (11, 30), (12, 14)):
    wd.row_dimensions[rr].height = h
for cell_ in (ke, kx):
    wd.conditional_formatting.add(cell_, FormulaRule(formula=[f"{cell_}>0"], fill=fill(BAD_F),
                                                     font=Font(color=BAD_T, bold=True)))
    wd.conditional_formatting.add(cell_, FormulaRule(formula=[f"{cell_}<=0"], fill=fill(GOOD_F),
                                                     font=Font(color=GOOD_T, bold=True)))


def table_header(row, cols_labels, bg=SLATE):
    for col, txt in cols_labels:
        c_ = wd[f"{col}{row}"]
        c_.value = txt
        style(c_, f=font(9, True, WHITE), bg=bg, a=al("center" if col not in "BL" else "left", "center",
                                                         wrap=True, indent=0 if col not in "BL" else 1),
              b=Border(left=Side(style="thin", color=WHITE), right=Side(style="thin", color=WHITE)))
    wd.row_dimensions[row].height = 32


def body_cell(cell, value, fmt=EUR0, bold=False, color=INK, bg=None, align="right"):
    cell.value = value
    style(cell, f=font(9.5, bold, color), bg=bg, a=al(align, "center", indent=1 if align == "left" else 0),
          b=Border(bottom=THIN), fmt=fmt)


# --- Récapitulatif par pièce ------------------------------------------------
section(wd, "B13:H13", "RÉCAPITULATIF PAR PIÈCE")
wd.row_dimensions[13].height = 24
table_header(14, [("B", "Pièce"), ("C", "Budget initial TTC"), ("D", "Devis final TTC"), ("E", "Écart (€)"),
                  ("F", "Matériaux DIY TTC"), ("G", "Total payé"), ("H", "Reste à payer")])
RP0 = 15
for k in range(20):
    rr = RP0 + k
    wd.row_dimensions[rr].height = 19
    bg = WHITE if k % 2 == 0 else STRIPE
    p_ = f"$B{rr}"
    body_cell(wd[f"B{rr}"], f'=IF({PIECE_CELL[k]}="","",{PIECE_CELL[k]})', fmt="General", align="left", bg=bg)
    body_cell(wd[f"C{rr}"], f'=IF({p_}="",0,SUMIF({S_("B")},{p_},{S_("F")}))', bg=bg)
    body_cell(wd[f"D{rr}"], f'=IF({p_}="",0,SUMIF({S_("B")},{p_},{S_("G")}))', bg=bg)
    body_cell(wd[f"E{rr}"], f'=IF({p_}="",0,SUMIF({S_("B")},{p_},{S_("H")}))', fmt=EUR0_SIGNED, bg=bg)
    body_cell(wd[f"F{rr}"], f'=IF({p_}="",0,SUMIF({M_("B")},{p_},{M_("I")}))', bg=bg)
    diy_paid_p = (f'SUMIFS({M_("I")},{M_("B")},{p_},{M_("J")},{AC["Commandé"]})'
                  f'+SUMIFS({M_("I")},{M_("B")},{p_},{M_("J")},{AC["Livré"]})')
    body_cell(wd[f"G{rr}"], f'=IF({p_}="",0,SUMIF({S_("B")},{p_},{S_("L")})+{diy_paid_p})', bg=bg)
    body_cell(wd[f"H{rr}"], f'=IF({p_}="",0,SUMIF({S_("B")},{p_},{S_("M")})+F{rr}-({diy_paid_p}))', bg=bg)
RP_NR = RP0 + 20
RP_TOT = RP_NR + 1
wd.row_dimensions[RP_NR].height = 19
body_cell(wd[f"B{RP_NR}"], "Pièce non renseignée / hors liste", fmt="General", align="left", color=INK2)
wd[f"B{RP_NR}"].font = font(9, False, INK2, i=True)
for col, tot in (("C", SUM_BUD), ("D", SUM_DEV), ("E", SUM_ECA), ("F", SUM_DIY),
                 ("G", f"{SUM_PAY}+{DIY_PAID}"), ("H", f"{SUM_RES}+{SUM_DIY}-{DIY_PAID}")):
    body_cell(wd[f"{col}{RP_NR}"], f"=ROUND({tot}-SUM({col}{RP0}:{col}{RP_NR - 1}),2)",
              fmt=EUR0_SIGNED if col == "E" else EUR0, color=INK2)
TOT_B = Border(top=Side(style="medium", color=SLATE), bottom=Side(style="medium", color=SLATE))
for col in "BCDEFGH":
    c_ = wd[f"{col}{RP_TOT}"]
    c_.value = "TOTAL" if col == "B" else f"=SUM({col}{RP0}:{col}{RP_NR})"
    style(c_, f=font(10, True, SLATE_D), bg="DCE4EC", b=TOT_B,
          a=al("left", indent=1) if col == "B" else al("right"),
          fmt="General" if col == "B" else (EUR0_SIGNED if col == "E" else EUR0))
wd.row_dimensions[RP_TOT].height = 22
wd.row_dimensions[RP_TOT + 1].height = 14

# --- Récapitulatif par corps de métier ---------------------------------------
RC_SEC = RP_TOT + 2
section(wd, f"B{RC_SEC}:I{RC_SEC}", "RÉCAPITULATIF PAR CORPS DE MÉTIER")
wd.row_dimensions[RC_SEC].height = 24
table_header(RC_SEC + 1, [("B", "Corps de métier"), ("C", "Budget initial TTC"), ("D", "Devis final / achats TTC"),
                          ("E", "Écart (€)"), ("F", "Coût prévisionnel TTC"), ("G", "Total payé"),
                          ("H", "Reste à payer"), ("I", "Rang")])
RC0 = RC_SEC + 2
for k in range(20):
    rr = RC0 + k
    wd.row_dimensions[rr].height = 19
    bg = WHITE if k % 2 == 0 else STRIPE
    c_ref = f"$B{rr}"
    body_cell(wd[f"B{rr}"], f'=IF({CORPS_CELL[k]}="","",{CORPS_CELL[k]})', fmt="General", align="left", bg=bg)
    for col, src in (("C", "F"), ("D", "G"), ("E", "H"), ("G", "L"), ("H", "M")):
        body_cell(wd[f"{col}{rr}"], f'=IF({c_ref}="",0,SUMIF({S_("C")},{c_ref},{S_(src)}))',
                  fmt=EUR0_SIGNED if col == "E" else EUR0, bg=bg)
    body_cell(wd[f"F{rr}"], f"=ROUND(C{rr}+E{rr},2)", bg=bg, bold=True)
RC_DIY = RC0 + 20
RC_NR = RC_DIY + 1
RC_TOT = RC_NR + 1
wd.row_dimensions[RC_DIY].height = 19
wd.row_dimensions[RC_NR].height = 19
body_cell(wd[f"B{RC_DIY}"], "Matériaux achetés en direct (DIY)", fmt="General", align="left", bg=SAGE_L, bold=True,
          color=SAGE_INK)
body_cell(wd[f"C{RC_DIY}"], f"={PA['diy']}", bg=SAGE_L)
body_cell(wd[f"D{RC_DIY}"], f"={SUM_DIY}", bg=SAGE_L)
body_cell(wd[f"E{RC_DIY}"], f"=ROUND(D{RC_DIY}-C{RC_DIY},2)", fmt=EUR0_SIGNED, bg=SAGE_L)
body_cell(wd[f"F{RC_DIY}"], f"=ROUND(C{RC_DIY}+E{RC_DIY},2)", bg=SAGE_L, bold=True)
body_cell(wd[f"G{RC_DIY}"], f"={DIY_PAID}", bg=SAGE_L)
body_cell(wd[f"H{RC_DIY}"], f"=ROUND(D{RC_DIY}-G{RC_DIY},2)", bg=SAGE_L)
body_cell(wd[f"B{RC_NR}"], "Corps de métier non renseigné / hors liste", fmt="General", align="left")
wd[f"B{RC_NR}"].font = font(9, False, INK2, i=True)
for col, tot in (("C", SUM_BUD), ("D", SUM_DEV), ("E", SUM_ECA), ("G", SUM_PAY), ("H", SUM_RES)):
    body_cell(wd[f"{col}{RC_NR}"], f"=ROUND({tot}-SUM({col}{RC0}:{col}{RC_DIY - 1}),2)",
              fmt=EUR0_SIGNED if col == "E" else EUR0, color=INK2)
body_cell(wd[f"F{RC_NR}"], f"=ROUND(C{RC_NR}+E{RC_NR},2)", color=INK2, bold=True)
for k in range(22):
    rr = RC0 + k
    bg = (WHITE if k % 2 == 0 else STRIPE) if k < 20 else (SAGE_L if k == 20 else None)
    body_cell(wd[f"I{rr}"], f'=IF(F{rr}<=0,"",RANK(F{rr},$F${RC0}:$F${RC_NR},0)+COUNTIF($F${RC0}:F{rr},F{rr})-1)',
              fmt="0", align="center", color=INK2, bg=bg)
for col in "BCDEFGHI":
    c_ = wd[f"{col}{RC_TOT}"]
    c_.value = "TOTAL" if col == "B" else (None if col == "I" else f"=SUM({col}{RC0}:{col}{RC_NR})")
    style(c_, f=font(10, True, SLATE_D), bg="DCE4EC", b=TOT_B,
          a=al("left", indent=1) if col == "B" else al("right"),
          fmt="General" if col == "B" else (EUR0_SIGNED if col == "E" else EUR0))
wd.row_dimensions[RC_TOT].height = 22

# Mises en forme conditionnelles des récapitulatifs
for rng_, r_first in ((f"E{RP0}:E{RP_TOT}", RP0), (f"E{RC0}:E{RC_TOT}", RC0)):
    wd.conditional_formatting.add(rng_, FormulaRule(formula=[f"E{r_first}>0.004"], font=Font(color=BAD_T, bold=True)))
    wd.conditional_formatting.add(rng_, FormulaRule(formula=[f"E{r_first}<-0.004"], font=Font(color=GOOD_T, bold=True)))
wd.conditional_formatting.add(f"B{RP0}:H{RP_NR}", FormulaRule(
    formula=[f"AND($C{RP0}=0,$D{RP0}=0,$F{RP0}=0,$G{RP0}=0)"], font=Font(color="B4BCC5")))
wd.conditional_formatting.add(f"B{RC0}:H{RC_NR}", FormulaRule(
    formula=[f"AND($C{RC0}=0,$D{RC0}=0,$F{RC0}=0,$G{RC0}=0)"], font=Font(color="B4BCC5")))
wd.conditional_formatting.add(f"F{RC0}:F{RC_NR}", DataBarRule(start_type="num", start_value=0, end_type="max",
                                                             color="A9BCCF", showValue=True))

# --- Top 6 des postes (alimente les graphiques) -------------------------------
section(wd, "K13:P13", "VOS 6 PRINCIPAUX POSTES DE DÉPENSES")
table_header(14, [("K", "#"), ("L", "Poste (corps de métier)"), ("M", "Coût prévisionnel"),
                  ("N", "Budget prévu"), ("O", "Devis / achats engagés"), ("P", "Déjà payé")])
T0 = 15
RANKS = f"$I${RC0}:$I${RC_NR}"
for k in range(6):
    rr = T0 + k
    bg = WHITE if k % 2 == 0 else STRIPE
    body_cell(wd[f"K{rr}"], k + 1, fmt="0", align="center", bold=True, color=SLATE, bg=bg)
    body_cell(wd[f"L{rr}"], f'=IFERROR(INDEX($B${RC0}:$B${RC_NR},MATCH(K{rr},{RANKS},0)),"")',
              fmt="General", align="left", bg=bg)
    for col, src in (("M", "F"), ("N", "C"), ("O", "D"), ("P", "G")):
        body_cell(wd[f"{col}{rr}"], f'=IFERROR(INDEX(${src}${RC0}:${src}${RC_NR},MATCH($K{rr},{RANKS},0)),0)',
                  bg=bg, bold=(col == "M"))
TA = T0 + 6
body_cell(wd[f"K{TA}"], "+", fmt="General", align="center", color=INK2)
body_cell(wd[f"L{TA}"], "Autres postes", fmt="General", align="left", color=INK2)
for col, src in (("M", "F"), ("N", "C"), ("O", "D"), ("P", "G")):
    body_cell(wd[f"{col}{TA}"], f"=MAX(0,ROUND({src}{RC_TOT}-SUM({col}{T0}:{col}{TA - 1}),2))", color=INK2,
              bold=(col == "M"))
TT = TA + 1
for col in "KLMNOP":
    c_ = wd[f"{col}{TT}"]
    c_.value = None if col == "K" else ("TOTAL" if col == "L" else f"=SUM({col}{T0}:{col}{TA})")
    style(c_, f=font(10, True, SLATE_D), bg="DCE4EC", b=TOT_B,
          a=al("left", indent=1) if col == "L" else al("right"), fmt=EUR0)


# --- Graphiques ----------------------------------------------------------------
def cp(sz=900, color=INK2, bold=False):
    return CharacterProperties(sz=sz, b=bold, solidFill=color, latin=DrawingFont(typeface=FONT))


def txpr(sz=900, color=INK2, bold=False):
    return RichText(p=[Paragraph(pPr=ParagraphProperties(defRPr=cp(sz, color, bold)), endParaRPr=cp(sz, color, bold))])


def make_title(text, sz=1100):
    props = cp(sz, SLATE_D, True)
    para = Paragraph(pPr=ParagraphProperties(defRPr=props), r=[RegularTextRun(rPr=props, t=text)])
    return Title(tx=Text(rich=RichText(p=[para])), overlay=False)


def no_border(chart):
    chart.graphical_properties = GraphicalProperties(ln=LineProperties(noFill=True))
    chart.roundedCorners = False


# Graphique 1 : anneau, répartition du coût prévisionnel (Top 6 + autres)
g1 = DoughnutChart(holeSize=55)
g1.title = make_title("Répartition du coût prévisionnel par poste")
data = Reference(wd, min_col=13, min_row=T0 - 1, max_row=TA)
cats = Reference(wd, min_col=12, min_row=T0, max_row=TA)
g1.add_data(data, titles_from_data=True)
g1.set_categories(cats)
s1 = g1.series[0]
for idx, col in enumerate(CHART_COLORS):
    pt = DataPoint(idx=idx)
    pt.graphicalProperties.solidFill = col
    pt.graphicalProperties.line.solidFill = WHITE
    pt.graphicalProperties.line.width = 19050
    s1.dPt.append(pt)
s1.dLbls = DataLabelList()
s1.dLbls.showPercent = True
s1.dLbls.showVal = False
s1.dLbls.showCatName = False
s1.dLbls.showSerName = False
s1.dLbls.showLegendKey = False
s1.dLbls.showLeaderLines = False
s1.dLbls.numFmt = '0%;;;'
s1.dLbls.txPr = txpr(900, WHITE, True)
g1.legend.position = "r"
g1.legend.overlay = False
g1.legend.txPr = txpr(850, INK)
g1.firstSliceAng = 0
g1.width = 17.2
g1.height = 6.5
no_border(g1)
wd.add_chart(g1, "K5")

# Graphique 2 : barres, budget prévu vs engagé vs payé
g2 = BarChart()
g2.type = "bar"
g2.grouping = "clustered"
g2.gapWidth = 55
g2.overlap = -5
g2.title = make_title("Budget prévu vs dépensé — principaux postes")
data2 = Reference(wd, min_col=14, max_col=16, min_row=T0 - 1, max_row=TA)
g2.add_data(data2, titles_from_data=True)
g2.set_categories(Reference(wd, min_col=12, min_row=T0, max_row=TA))
for s_, col in zip(g2.series, ("B8C2CC", CHART_COLORS[0], CHART_COLORS[2])):
    s_.graphicalProperties.solidFill = col
    s_.graphicalProperties.line.solidFill = WHITE
    s_.graphicalProperties.line.width = 9525
g2.x_axis.scaling.orientation = "maxMin"
g2.y_axis.crosses = "max"
g2.x_axis.delete = False
g2.y_axis.delete = False
g2.y_axis.numFmt = NumFmt(formatCode='#,##0 "€"', sourceLinked=False)
g2.y_axis.majorGridlines = ChartLines(spPr=GraphicalProperties(ln=LineProperties(solidFill="E3E8EE")))
g2.y_axis.graphicalProperties = GraphicalProperties(ln=LineProperties(noFill=True))
g2.x_axis.graphicalProperties = GraphicalProperties(ln=LineProperties(solidFill="C9D1D9"))
g2.x_axis.txPr = txpr(850, INK)
g2.y_axis.txPr = txpr(800, INK2)
g2.x_axis.majorTickMark = "none"
g2.y_axis.majorTickMark = "none"
g2.legend.position = "b"
g2.legend.overlay = False
g2.legend.txPr = txpr(850, INK)
g2.width = 17.2
g2.height = 9.1
no_border(g2)
wd.add_chart(g2, f"K{TT + 2}")

# --- Comment lire ce tableau de bord ----------------------------------------
HELP0 = RC_SEC
section(wd, f"K{HELP0}:P{HELP0}", "COMMENT LIRE CE TABLEAU DE BORD")
HELP = [
    ("Budget prévu", "somme des budgets initiaux des postes + enveloppe matériaux (Paramètres)."),
    ("Coût prévisionnel", "devis final quand il est connu, sinon budget initial ; + coût de la liste de matériaux."),
    ("Écart", "coût prévisionnel – budget prévu. Vert = économie, rouge = dépassement."),
    ("Déjà payé", "acomptes + soldes versés + matériaux au statut « Commandé » ou « Livré »."),
    ("Reste à payer", "devis finaux – montants versés + matériaux « À acheter »."),
    ("Non renseigné / hors liste", "montants saisis sans pièce ou sans corps de métier : complétez ces lignes "
                                   "dans l'onglet de suivi."),
    ("Rang", "classement des corps de métier par coût prévisionnel ; il alimente les deux graphiques."),
]
rr = HELP0 + 2
for lab, txt in HELP:
    c_ = merge(wd, f"K{rr}:P{rr + 1}", None, a=al("left", "center", wrap=True, indent=1), b=Border(bottom=THIN))
    c_.value = rich((lab + " : ", 9, True, SLATE_D), (txt, 9, False, INK2))
    rr += 2

page_setup(wd)
wd.page_setup.fitToHeight = 1

# Feuille active à l'ouverture : mode d'emploi
wb.active = 0
for sh in wb.worksheets:
    sh.sheet_view.tabSelected = sh is wp

wb.save(OUT)
print("OK ->", OUT)
print("Lignes clés :", dict(L0=L0, RP0=RP0, RC0=RC0, T0=T0, TA=TA, TT=TT, RC_TOT=RC_TOT, HELP0=HELP0))
