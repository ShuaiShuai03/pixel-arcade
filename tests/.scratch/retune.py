import sys,re
p='src/games/gem-match-levels.js'
s=open(p).read()
for arg in sys.argv[1:]:
    name,new=arg.split('=')
    i=s.index(f"'{name}',")
    j=s.find("  garden(", i)
    if j<0: j=len(s)
    block=s[i:j]
    m=re.search(r"\n    (\d+),\n    4,",block)
    old=m.group(1)
    nb=block.replace(f"\n    {old},\n    4,",f"\n    {new},\n    4,",1)
    nb=nb.replace(f"in {old} moves",f"in {new} moves").replace(f"{old}步内",f"{new}步内")
    s=s[:i]+nb+s[j:]
open(p,'w').write(s)
