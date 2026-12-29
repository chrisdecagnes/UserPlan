#!/usr/bin/env python3
"""Dessins SVG des images du store (pilote, icône du pilote, aperçus du widget) -> docs/images-src.
L'image de l'app est une photo (docs/images-src/app-image.jpg, voir CREDITS.md).
Rendu PNG aux tailles Homey : voir docs/PUBLICATION.md."""
import os
OUT=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'docs', 'images-src') + os.sep
SKIN='#E9B896'; SKIN2='#C68B66'
def svg(w,h,body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>'

# ---------------------------------------------------------------- app image: house cross-section
def tree(x,y,s=1,c='#5BAE6A'):
    return (f'<rect x="{x-8*s}" y="{y-70*s}" width="{16*s}" height="{70*s}" rx="{4*s}" fill="#8A6244"/>'
            f'<circle cx="{x}" cy="{y-110*s}" r="{55*s}" fill="{c}"/><circle cx="{x-35*s}" cy="{y-80*s}" r="{35*s}" fill="{c}"/>'
            f'<circle cx="{x+35*s}" cy="{y-82*s}" r="{38*s}" fill="{c}"/><circle cx="{x+15*s}" cy="{y-135*s}" r="{30*s}" fill="#6CC07A" opacity=".7"/>')

def seated(x,y,shirt,hair,pants='#2B3A67'):
    # x,y = hip, facing right
    return (f'<path d="M{x-6} {y+2} L{x+70} {y+2}" stroke="{pants}" stroke-width="26" stroke-linecap="round"/>'
            f'<path d="M{x+70} {y+2} L{x+72} {y+68} L{x+92} {y+68}" stroke="{pants}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
            f'<path d="M{x-22} {y+8} C{x-26} {y-40} {x-14} {y-92} {x+14} {y-96} C{x+36} {y-98} {x+30} {y-40} {x+22} {y+8} Z" fill="{shirt}"/>'
            f'<path d="M{x+14} {y-78} L{x+48} {y-30} L{x+88} {y-30}" stroke="{shirt}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
            f'<circle cx="{x+92}" cy="{y-30}" r="9" fill="{SKIN}"/>'
            f'<rect x="{x+4}" y="{y-112}" width="16" height="20" fill="{SKIN2}"/>'
            f'<circle cx="{x+16}" cy="{y-132}" r="28" fill="{SKIN}"/>'
            f'<path d="M{x-12} {y-128} C{x-16} {y-170} {x+38} {y-176} {x+44} {y-140} C{x+30} {y-150} {x+14} {y-150} {x+6} {y-140} C{x+4} {y-126} {x-4} {y-112} {x-12} {y-112} Z" fill="{hair}"/>')

def standing(x,y,shirt,hair,pants='#3A3F55',arm_out=False):
    # x = centre, y = feet
    arm = (f'<path d="M{x+22} {y-150} L{x+52} {y-100}" stroke="{shirt}" stroke-width="18" stroke-linecap="round"/><circle cx="{x+54}" cy="{y-96}" r="9" fill="{SKIN}"/>')
    arm2 = (f'<path d="M{x-22} {y-150} L{x-40} {y-195}" stroke="{shirt}" stroke-width="18" stroke-linecap="round"/><circle cx="{x-42}" cy="{y-200}" r="9" fill="{SKIN}"/>') if arm_out else (f'<path d="M{x-22} {y-150} L{x-30} {y-100}" stroke="{shirt}" stroke-width="18" stroke-linecap="round"/><circle cx="{x-31}" cy="{y-95}" r="9" fill="{SKIN}"/>')
    return (f'<rect x="{x-20}" y="{y-95}" width="16" height="95" rx="8" fill="{pants}"/><rect x="{x+4}" y="{y-95}" width="16" height="95" rx="8" fill="{pants}"/>'
            f'<rect x="{x-26}" y="{y-170}" width="52" height="88" rx="22" fill="{shirt}"/>{arm}{arm2}'
            f'<rect x="{x-7}" y="{y-186}" width="14" height="20" fill="{SKIN2}"/>'
            f'<circle cx="{x}" cy="{y-206}" r="27" fill="{SKIN}"/>'
            f'<path d="M{x-29} {y-206} C{x-32} {y-246} {x+32} {y-246} {x+29} {y-206} C{x+20} {y-222} {x-20} {y-222} {x-29} {y-206} Z" fill="{hair}"/>')

def cal(x,y,w,h):
    cells=''
    cols=['#E6E9F0']*35
    for i in (8,9,15,16,22,23): cols[i]='#2E9E74'
    for i in (25,26,27,28): cols[i]='#F2A93B'
    for i in (2,3): cols[i]='#7D93F0'
    cw=(w-12)/7; ch=(h-26)/5
    for i,c in enumerate(cols):
        cx=x+6+(i%7)*cw; cy=y+20+(i//7)*ch
        cells+=f'<rect x="{cx+2:.1f}" y="{cy+2:.1f}" width="{cw-4:.1f}" height="{ch-4:.1f}" rx="1.5" fill="{c}"/>'
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="#fff" stroke="#D8CBB8" stroke-width="2"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="16" rx="8" fill="#3B5BDB"/><rect x="{x}" y="{y+8}" width="{w}" height="8" fill="#3B5BDB"/>'
            f'<rect x="{x+20}" y="{y-8}" width="6" height="18" rx="3" fill="#555"/><rect x="{x+w-26}" y="{y-8}" width="6" height="18" rx="3" fill="#555"/>'+cells)

def app_image():
    b=('<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFDDFB"/><stop offset="1" stop-color="#EEF6FF"/></linearGradient>'
       '<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22305E"/><stop offset="1" stop-color="#3A4C8C"/></linearGradient>'
       '<radialGradient id="lamp" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#FFE7A8" stop-opacity=".9"/><stop offset="1" stop-color="#FFE7A8" stop-opacity="0"/></radialGradient>'
       '<clipPath id="bed"><rect x="200" y="262" width="296" height="168"/></clipPath></defs>')
    b+='<rect width="1000" height="700" fill="url(#sky)"/>'
    b+='<circle cx="900" cy="95" r="72" fill="#FFF6D6" opacity=".7"/><circle cx="900" cy="95" r="46" fill="#FFD166"/>'
    b+='<ellipse cx="130" cy="120" rx="70" ry="22" fill="#fff" opacity=".9"/><ellipse cx="170" cy="105" rx="45" ry="25" fill="#fff" opacity=".9"/>'
    b+='<ellipse cx="300" cy="640" rx="520" ry="80" fill="#A9D79B"/><ellipse cx="820" cy="650" rx="420" ry="70" fill="#9ACF8C"/>'
    b+='<rect x="0" y="608" width="1000" height="92" fill="#8FC67F"/>'
    b+=tree(95,615,1.25)+tree(905,615,1.1,'#4FA061')
    # house
    b+='<rect x="186" y="246" width="628" height="370" fill="#B9886A"/>'
    b+='<path d="M160 262 L500 70 L840 262 Z" fill="#C8553D"/><path d="M160 262 L500 70 L840 262" fill="none" stroke="#A4432F" stroke-width="12" stroke-linejoin="round"/>'
    b+='<rect x="660" y="120" width="44" height="80" fill="#A4432F"/>'
    b+='<circle cx="500" cy="185" r="34" fill="#FFF3DD" stroke="#A4432F" stroke-width="8"/><path d="M466 185h68M500 151v68" stroke="#A4432F" stroke-width="6"/>'
    # rooms
    b+='<rect x="200" y="262" width="296" height="168" fill="url(#night)"/>'
    b+='<rect x="506" y="262" width="294" height="168" fill="#FFF1D6"/>'
    b+='<rect x="200" y="442" width="600" height="168" fill="#F3E7D7"/>'
    b+='<rect x="186" y="430" width="628" height="12" fill="#8E654A"/><rect x="496" y="262" width="10" height="168" fill="#8E654A"/>'
    # bedroom
    b+='<g clip-path="url(#bed)">'
    b+='<rect x="226" y="286" width="84" height="70" rx="6" fill="#1A244A" stroke="#C9D3F5" stroke-width="5"/>'
    b+='<circle cx="282" cy="310" r="16" fill="#FFE9A8"/><circle cx="290" cy="304" r="14" fill="#1A244A"/>'
    for sx,sy in ((244,300),(256,334),(296,340)): b+=f'<circle cx="{sx}" cy="{sy}" r="2.6" fill="#fff"/>'
    b+='<rect x="318" y="372" width="160" height="40" rx="6" fill="#7A563F"/><rect x="318" y="340" width="14" height="72" rx="5" fill="#7A563F"/>'
    b+='<rect x="330" y="362" width="146" height="18" rx="6" fill="#F4F4F8"/><rect x="336" y="350" width="40" height="18" rx="8" fill="#fff"/>'
    b+=f'<circle cx="360" cy="350" r="15" fill="{SKIN}"/><path d="M345 352 C343 332 372 328 376 345 C366 340 354 342 345 352 Z" fill="#6B3E26"/>'
    b+='<path d="M368 356 C380 344 470 344 478 356 L478 382 L368 382 Z" fill="#6C8EF5"/><path d="M380 360 L470 360" stroke="#5574E0" stroke-width="3"/>'
    b+='<path d="M372 318 q8 -10 16 0 M392 302 q6 -8 12 0" stroke="#C9D3F5" stroke-width="3" fill="none" stroke-linecap="round"/>'
    b+='<rect x="430" y="398" width="40" height="32" rx="4" fill="#5B4231"/>'
    b+='</g>'
    # office
    b+=cal(514,282,72,60)
    b+='<rect x="722" y="284" width="60" height="64" rx="6" fill="#CDE8FB" stroke="#fff" stroke-width="5"/><circle cx="762" cy="304" r="11" fill="#FFD166"/><path d="M752 284v64M722 316h60" stroke="#fff" stroke-width="4"/>'
    b+='<rect x="640" y="372" width="150" height="10" rx="3" fill="#8E654A"/><rect x="772" y="382" width="10" height="48" fill="#8E654A"/><rect x="648" y="382" width="10" height="48" fill="#8E654A"/>'
    b+='<path d="M676 368 L724 368" stroke="#9AA3B5" stroke-width="6" stroke-linecap="round"/><path d="M724 369 L708 322" stroke="#5E6678" stroke-width="7" stroke-linecap="round"/>'
    b+='<rect x="748" y="352" width="16" height="20" rx="3" fill="#fff"/><path d="M764 357 q8 3 0 10" stroke="#fff" stroke-width="3" fill="none"/>'
    # seated person, scaled
    b+='<g transform="translate(600,386) scale(.62)">'+seated(0,0,'#2E9E74','#3D2C24')+'</g>'
    b+='<rect x="572" y="378" width="10" height="52" fill="#555B6E"/><rect x="572" y="384" width="44" height="8" rx="3" fill="#555B6E"/><rect x="570" y="328" width="8" height="58" rx="4" fill="#555B6E"/>'
    b+='<path d="M534 430 c-4 -30 -2 -44 6 -56 m-6 56 c6 -24 16 -34 26 -36" stroke="#4E9A5B" stroke-width="7" fill="none" stroke-linecap="round"/><rect x="524" y="412" width="24" height="18" rx="3" fill="#D97B4F"/>'
    # living room
    b+='<rect x="222" y="470" width="120" height="80" rx="6" fill="#fff" stroke="#D8CBB8" stroke-width="3"/><path d="M232 540 l30 -34 22 20 18 -16 30 30 Z" fill="#9CCB8F"/><circle cx="314" cy="494" r="9" fill="#FFD166"/>'
    b+='<rect x="230" y="548" width="190" height="44" rx="14" fill="#3B5BDB"/><rect x="230" y="522" width="190" height="34" rx="14" fill="#5574E0"/><rect x="220" y="540" width="24" height="54" rx="10" fill="#3B5BDB"/><rect x="406" y="540" width="24" height="54" rx="10" fill="#3B5BDB"/>'
    b+='<rect x="236" y="592" width="8" height="18" fill="#2B3A67"/><rect x="406" y="592" width="8" height="18" fill="#2B3A67"/>'
    # person on sofa (front, seated)
    b+=(f'<rect x="300" y="500" width="48" height="56" rx="20" fill="#F2A93B"/>'
        f'<rect x="296" y="548" width="56" height="18" rx="9" fill="#2B3A67"/>'
        f'<circle cx="324" cy="482" r="22" fill="{SKIN}"/><path d="M300 486 C296 448 352 448 348 486 C344 466 304 466 300 486 Z" fill="#B5652E"/>'
        f'<rect x="306" y="516" width="38" height="26" rx="3" fill="#fff"/><path d="M325 516 v26" stroke="#ddd" stroke-width="2"/>')
    b+='<rect x="452" y="560" width="70" height="10" rx="4" fill="#8E654A"/><rect x="458" y="570" width="8" height="40" fill="#8E654A"/><rect x="508" y="570" width="8" height="40" fill="#8E654A"/><rect x="476" y="540" width="20" height="20" rx="4" fill="#fff"/>'
    b+='<path d="M440 442 v34" stroke="#8E654A" stroke-width="3"/><path d="M420 476 h40 l-10 22 h-20 Z" fill="#FFD166"/><ellipse cx="440" cy="530" rx="40" ry="30" fill="url(#lamp)"/>'
    # door + leaving person with suitcase
    b+='<rect x="700" y="470" width="82" height="140" rx="4" fill="#BFE6FF"/><path d="M700 470 L740 480 L740 610 L700 610 Z" fill="#8E654A"/><circle cx="732" cy="545" r="4" fill="#F2C14E"/>'
    b+='<g transform="translate(640,606) scale(.68) translate(-640,-606)">'+standing(640,606,'#E0565B','#2A2A2A','#2B3A67',arm_out=True)+'</g>'
    b+='<rect x="674" y="530" width="52" height="66" rx="9" fill="#F2A93B"/><path d="M688 530 v-16 h24 v16" stroke="#555" stroke-width="5" fill="none"/><path d="M684 550h32M684 570h32" stroke="#D88E22" stroke-width="4"/><circle cx="684" cy="602" r="6" fill="#444"/><circle cx="716" cy="602" r="6" fill="#444"/>'
    b+='<path d="M694 514 L694 506" stroke="#555" stroke-width="4"/>'
    return svg(1000,700,b)

# ---------------------------------------------------------------- driver image (white background)
def badge(cx,cy,r,bg,inner):
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{bg}"/><g transform="translate({cx},{cy})">{inner}</g>'
ICON_LAPTOP='<rect x="-40" y="-32" width="80" height="52" rx="7" fill="#fff"/><rect x="-32" y="-24" width="64" height="36" rx="3" fill="#2E9E74"/><path d="M-54 26 h108 l-8 10 h-92 Z" fill="#fff"/>'
ICON_HOUSE='<path d="M-44 0 L0 -40 L44 0" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-32 -6 V38 H32 V-6" fill="#fff"/><rect x="-10" y="12" width="20" height="26" rx="3" fill="#3B5BDB"/>'
ICON_MOON='<path d="M14 -42 A44 44 0 1 0 42 18 A34 34 0 0 1 14 -42 Z" fill="#fff"/><circle cx="30" cy="-30" r="5" fill="#fff"/>'
ICON_CASE='<rect x="-40" y="-22" width="80" height="58" rx="10" fill="#fff"/><path d="M-16 -22 v-12 h32 v12" stroke="#fff" stroke-width="8" fill="none"/><path d="M-40 4 h80" stroke="#F2A93B" stroke-width="6"/>'
def driver_image():
    b='<rect width="1000" height="1000" fill="#FFFFFF"/>'
    b+='<defs><clipPath id="av"><circle cx="500" cy="470" r="250"/></clipPath></defs><circle cx="500" cy="470" r="250" fill="#EEF2FF"/><g clip-path="url(#av)">'
    # person bust
    b+=f'<path d="M300 760 C300 610 400 548 500 548 C600 548 700 610 700 760 Z" fill="#3B5BDB"/>'
    b+=f'<rect x="472" y="500" width="56" height="60" rx="12" fill="{SKIN2}"/><circle cx="500" cy="420" r="110" fill="{SKIN}"/>'
    b+='<path d="M388 430 C372 300 470 270 520 290 C580 280 640 330 612 430 C600 380 560 360 520 362 C470 360 420 380 388 430 Z" fill="#3D2C24"/>'
    b+='<circle cx="460" cy="430" r="9" fill="#3D2C24"/><circle cx="540" cy="430" r="9" fill="#3D2C24"/><path d="M466 470 q34 24 68 0" stroke="#B96E4F" stroke-width="8" fill="none" stroke-linecap="round"/></g>'
    b+=badge(215,300,92,'#2E9E74',ICON_LAPTOP)
    b+=badge(785,300,92,'#3B5BDB',ICON_HOUSE)
    b+=badge(215,640,92,'#2B3A67',ICON_MOON)
    b+=badge(785,640,92,'#F2A93B',ICON_CASE)
    # week strip
    cols=['#2E9E74','#E6E9F0','#2E9E74','#E6E9F0','#2E9E74','#F2A93B','#F2A93B']
    for i,c in enumerate(cols):
        b+=f'<rect x="{230+i*80}" y="800" width="64" height="64" rx="16" fill="{c}"/>'
    b+='<rect x="210" y="780" width="580" height="104" rx="28" fill="none" stroke="#E1E5EE" stroke-width="4"/>'
    return svg(1000,1000,b)

# ---------------------------------------------------------------- driver icon (line, transparent, 960)
def driver_icon():
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 960"><g fill="none" stroke="#000" stroke-width="44" stroke-linecap="round" stroke-linejoin="round">'
            '<path d="M80 440 L480 90 L880 440"/><path d="M170 370 V870 H790 V370"/>'
            '<circle cx="480" cy="470" r="110"/><path d="M290 870 C290 720 375 640 480 640 C585 640 670 720 670 870"/>'
            '</g></svg>')

# ---------------------------------------------------------------- widget preview (no text, transparent)
def widget_preview(dark):
    card = '#2C2C2E' if dark else '#FFFFFF'
    bar = '#4A4A4E' if dark else '#E4E4E8'
    bar2 = '#3A3A3D' if dark else '#EFEFF2'
    tile = '#3A3A3D' if dark else '#F1F1F4'
    green_bg = '#1F3F37' if dark else '#DCEFE8'
    green = '#3FB08F' if dark else '#2E7D6B'
    line = '#3A3A3D' if dark else '#ECECEF'
    sh = '0.45' if dark else '0.12'
    b=(f'<defs><filter id="s" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="12" stdDeviation="22" flood-color="#000" flood-opacity="{sh}"/></filter></defs>')
    X,Y,W,H=112,282,800,460
    b+=f'<rect x="{X}" y="{Y}" width="{W}" height="{H}" rx="48" fill="{card}" filter="url(#s)"/>'
    # header : pill + counters (shapes only)
    b+=f'<rect x="{X+36}" y="{Y+36}" width="190" height="52" rx="26" fill="{green_bg}"/><circle cx="{X+66}" cy="{Y+62}" r="12" fill="{green}"/><rect x="{X+90}" y="{Y+55}" width="110" height="14" rx="7" fill="{green}" opacity=".7"/>'
    for i,c in enumerate(['#8A8A8E',green,'#F2A93B']):
        cx=X+W-210+i*70
        b+=f'<circle cx="{cx}" cy="{Y+62}" r="12" fill="{c}"/><rect x="{cx+18}" y="{Y+56}" width="22" height="12" rx="6" fill="{bar}"/>'
    def row(y, states):
        s=f'<circle cx="{X+82}" cy="{y}" r="44" fill="{green_bg}"/><circle cx="{X+82}" cy="{y-10}" r="14" fill="{green}"/><path d="M{X+58} {y+24} q24 -30 48 0" fill="{green}"/>'
        s+=f'<rect x="{X+148}" y="{y-26}" width="180" height="22" rx="11" fill="{bar}"/><rect x="{X+148}" y="{y+12}" width="130" height="16" rx="8" fill="{bar2}"/>'
        for i,(kind,on) in enumerate(states):
            tx=X+W-300+i*94; ty=y-40
            bg = green_bg if on and kind!='sun' else tile
            s+=f'<rect x="{tx}" y="{ty}" width="80" height="80" rx="22" fill="{bg}"/>'
            cx,cy=tx+40,ty+40
            if kind=='laptop':
                col = green if on else '#9A9AA0'
                s+=f'<rect x="{cx-20}" y="{cy-16}" width="40" height="26" rx="4" fill="{col}"/><rect x="{cx-26}" y="{cy+12}" width="52" height="6" rx="3" fill="{col}"/>'
            elif kind=='house':
                col = green if on else '#9A9AA0'
                s+=f'<path d="M{cx-22} {cy+2} L{cx} {cy-20} L{cx+22} {cy+2} V{cy+22} H{cx-22} Z" fill="{col}"/>'
            elif kind=='sun':
                s+=f'<circle cx="{cx}" cy="{cy}" r="14" fill="#F2A93B"/>'
                for k in range(8):
                    import math
                    a=k*math.pi/4; s+=f'<path d="M{cx+21*math.cos(a):.1f} {cy+21*math.sin(a):.1f} L{cx+27*math.cos(a):.1f} {cy+27*math.sin(a):.1f}" stroke="#F2A93B" stroke-width="5" stroke-linecap="round"/>'
            elif kind=='moon':
                s+=f'<path d="M{cx+6} {cy-20} A20 20 0 1 0 {cx+20} {cy+8} A15 15 0 0 1 {cx+6} {cy-20} Z" fill="#7D93F0"/>'
        return s
    b+=row(Y+190,[('laptop',True),('house',True),('sun',False)])
    b+=f'<rect x="{X+36}" y="{Y+282}" width="{W-72}" height="3" rx="1.5" fill="{line}"/>'
    b+=row(Y+370,[('laptop',False),('house',True),('moon',False)])
    return svg(1024,1024,b)

files={'driver-image.svg':driver_image(),'driver-icon.svg':driver_icon(),
       'widget-preview-light.svg':widget_preview(False),'widget-preview-dark.svg':widget_preview(True)}
for n,c in files.items(): open(OUT+n,'w').write(c)
print('ok')
