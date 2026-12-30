import sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src)
im.thumbnail((1000, 1000))
im.save(dst, optimize=True)
print(dst, im.size)
