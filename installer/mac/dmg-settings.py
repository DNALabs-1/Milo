# Milo's Mac disk image: a branded window with Milo on the left and Applications on the right.
# dmgbuild -s installer/mac/dmg-settings.py -D app=<Milo.app> -D bg=<dmg-bg.png> -D icon=<Milo.icns> Milo <out.dmg>
import os.path
app = defines['app']
files = [app]
symlinks = {'Applications': '/Applications'}
badge_icon = None
icon = defines.get('icon')
background = defines['bg']            # dmg-bg@2x.png next to it is used on Retina screens
window_rect = ((200, 140), (660, 400))
default_view = 'icon-view'
show_status_bar = False; show_tab_view = False; show_toolbar = False; show_pathbar = False; show_sidebar = False
icon_size = 112
text_size = 13
icon_locations = {os.path.basename(app): (170, 210), 'Applications': (490, 210)}
hide_extensions = [os.path.basename(app)]
format = 'UDZO'
filesystem = 'HFS+'
