"""pad_inject.py - game controllers in every AppVerse app (18 Nov 2026).

serve_apps.py runs every .html app it serves through inject(): one tag, <script src="/pad.js">,
goes in just before the page's last </body>. pad.js (also used by the Amigo Arcade and the Games
Arcade) turns an Xbox / PlayStation / Switch controller into the keys and clicks a game already
understands, and stands aside for a game that reads controllers itself (Squad Leader). With no
controller connected it does nothing.

The app files on disk are never changed.
"""

TAG = b'<script src="/pad.js" data-mode="game"></script>'

# 23 Dec 2026: midi-keys.js rides along. A USB music keyboard presses the piano a page already draws
# (about 17 of the 351 music apps have one); on a page with no piano it does nothing and never asks for
# MIDI. A page that reads MIDI itself is left alone, so no note sounds twice.
MIDI_TAG = b'<script src="/midi-keys.js"></script>'


def tags_for(html: bytes) -> bytes:
    """The tags this page needs: pad.js, and midi-keys.js unless the page reads MIDI itself. A page that
    already loads pad.js gets nothing: that is the Games Arcade menu, which is not a game (the games it
    opens are separate pages and get their own tags)."""
    if b"pad.js" in html:
        return b""
    if b"requestMIDIAccess" in html or b"midi-keys.js" in html:
        return TAG
    return TAG + MIDI_TAG


def inject(html: bytes) -> bytes:
    """The page with its tags added just before the last </body>, or unchanged if it needs none."""
    tags = tags_for(html)
    if not tags:
        return html
    low = html.lower()
    at = low.rfind(b"</body>")
    if at < 0:
        return html + tags
    # a "</body>" inside a script's text (a loader building a page) is not the real one:
    # putting the tag there would break that script, so add it at the very end instead
    if low.rfind(b"<script", 0, at) > low.rfind(b"</script>", 0, at):
        return html + tags
    return html[:at] + tags + html[at:]
