/* The texts that editors used to open with, as short marks. See views/question.js. */
export function mark(t) { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (Math.imul(a, 33) ^ c) >>> 0; b = (Math.imul(b, 31) + c) >>> 0; } return ((a % 60466176).toString(36).padStart(5, '0') + (b % 46656).toString(36).padStart(3, '0')); }
export const OLD = new Set((`
00eqw79u 01jdz0qb 02lzpnm5 040s5txv 05gjoy1o 06r1udno 0amq8yqe 0b0q9q9z 0eitojvy 0gww0agm 0h1mn8s3 0ih2jpgn 0kw4ks8i 0lr1ssrw 0lypkb34 0md0g7ge 0no2eimk 0o3ric8o 0p5onaff 0pn2pmm9
0qwnegok 0r63ql44 0rm3n71v 0sw7jadv 0u6czarx 0u6ykfea 0v2zwv86 0zv8ealy 10og7sh1 12eevect 12qemoea 12wn581n 14nefyql 15bw9wn7 164czst9 181dnket 18hnio92 19s2dzyf 19tcncav 1ac7rqnv
1azdog8m 1bwi63ii 1c53uoai 1cttg6y2 1goa7uvb 1hhzarhq 1p9bxeyh 1ppem4us 1t8178t5 1yq64sus 1yycla2f 216j5whj 224werls 22i9wstm 23qsm1ai 256s8fcw 25x83bfb 26le11id 27w14opy 2b6dbrgv
2b6y47ge 2cmtt37z 2cpk7nev 2drox04l 2enj90zr 2f9t5sep 2fadtst5 2g6qrx3f 2iquhkdv 2oc1bjt7 2odoy056 2ola3a9n 2rt8zutf 2tbt2q0g 2v65g9xy 2zucggh0 30957fgf 30adnv6x 31ulfkw3 32inz075
32ojwg6a 32tkw5g0 33hl5rm5 348ey47k 34sm67xu 34xnk96w 364adsxb 3eqywtae 3g0yy4cg 3gfr83a6 3ifl77ij 3khupl5f 3l1a8452 3mthsejo 3nas0o8y 3ow3ejxe 3pg1fw07 3rcip4jn 3rhhxni3 3ruisyeu
3tsznmdr 3xrwfult 3xtstu2x 3yoj6tpo 40x63x8b 44swybbi 45vec31w 4bwhozyq 4hp68cou 4i3z8t0o 4i409aof 4jdk2jea 4jktayh2 4joa1jrz 4jovf8ip 4o2xxeop 4p0z818q 4q8wxbt5 4uvvhk17 4vxx6oxe
4xu4tffx 4z9adsc5 4zn5o4ss 503xmuv0 504yleml 54n24fr2 552vpetj 59lg2aeg 5cggatyw 5exck88u 5fsd8qy0 5g0rykpa 5gcye1va 5gf4t37r 5hhf6mhq 5hyuonuw 5il5tgvh 5iqyuwuu 5jzjmq46 5lqismtk
5mzzi2dc 5qbw52kn 5qi7wnqo 5uqfqy5q 5ygt1jn7 5zzjb235 60g4sp32 61f9o452 63i3wpu2 64t0vm2l 65npd6zl 65vkxrav 66e8grh6 67np6gu8 69uj781v 6a0b8b4k 6ddx0kig 6edowoow 6gpvrf2n 6jxvn4a1
6mdsxip3 6ow8y35y 6pq63bad 6rakldqn 6rilndq3 6rk35vk7 6tl1gwp4 6uaxsnra 6wvtyrnq 6ypbjrfv 6z1ndicd 6zyvfiav 6zzg1dfv 7002mnhi 70wfd2if 727yv6o9 73rg54yp 73xfw31c 756daj84 758bh6yj
75huigko 79dru6be 7ar0i7j6 7ayd8xwy 7b5dvl1z 7bffr6cl 7czea4iw 7f70hveh 7k7k0ijk 7qyclbfr 7rtseiek 7vgcwu96 7x97ep56 7z0zqcwm 7zafa0os 7zdhar5a 7zwdlafv 81cztbhr 81hz3vi7 83nci04e
84n9mw8k 86zq9n05 89pn0cpw 8aq14w34 8as1f4vv 8ewgnk5f 8gfqsncu 8kd6s6ni 8lhopovr 8n5cmyjc 8qpiq1zg 8r1b61l8 8sdgfsfr 8uendr83 8vze9o85 8x8nqiuw 8xx2kdb8 8ycxvie7 8ylfibss 90574mga
90jbuk3q 927t1h83 9465sgja 9cyy2r8s 9dkdo1po 9f8l9tet 9h25r677 9k10s02y 9l5l4lus 9lcm1k2j 9lr711r1 9ojp1bdz 9qej21ci 9qvu306d 9rts4wgc 9slnxva3 9u3imy9c 9uuqxzst 9v5rt8wl 9zfbj8yz
a0v2jw0h a3ursd2a a4q92uqk a5s8k0pu a62yhzfh a6p88mvg a6s5yhf2 a8v7zywr a9s1vizv adkivx9j ag8l2uq6 aglkbo23 agpxyxl6 ainhpoxd amv39tm1 apuck6qs aqfz0wg8 arslpjor at23phqj au72p1jf
avmg3brh avr8qk3u awo6arr0 ax0dnbwn axazcu56 aybcocbo ayl8f8f3 b3yci6b2 b5tmm34g b60a3jtz bel484tq bfhm5fcp bgblm9ze bghf2mda bignkmhu bizf1can blwzbnv7 bnsm7xjz bo70k2ig bogbe2cg
bpgl6euc bxepzl67 bxl6x4n9 bztocxyq c12ylnzx c3lctg9n c4eautjy c64jqlm2 c651sfx8 c7q4zmgz c8zdyk9u c9vgygas cd8b6h6k cf0mlevv cgmh2kgc cgu3owty chqthyd5 ckzfhmzp clptypzy ctxyhde1
cuk35frn cx5bscgo d4wr0b3s d7bs1vj5 d8csyma2 dakglsan dcclbrsp ddjpva6z ddwpohz8 de7l3jux djfc55m5 djr5z2r7 dkrqyoj8 dl3yr2qz dmji9dun dn4i802y dopevrtl dp6jg590 dpdxaxks dt88ciym
duw5e6mm dvhrmksg dwvib7o3 dx7xfyzd dxwk520b dy8vlhhd e06vhckz e2gkqjfg e3j8esx2 e3uulgw7 e3xtm07o e4nj40hg e65k6td2 e7wm7as9 ea6s7isj eb3rfw1n eb6qvz9f ecleg9lc edgazvzt edzdevc2
ee1fb171 ee4ub2o1 eeq4ykvc eg63djyp ejs0xg7b ejvw7vj9 en74abpe enkqkohk erp1z49v es1f14e1 eto10v20 evheqxn6 ex7vsuzg ez229e81 ezrdlj57 f82kmpic f82q3c9b fdlfxxrz fg6i9ei5 fgaqarpi
fj06s77o fj8dlcw3 fjaxazha fkrc5wmh fmzvwwmq fn4b0pm0 fnql6wgg frkxgxwc fw1nayw6 fze9vll1 g0qqaswe g4jy0wus g558suwu g5fncqa4 g6shbphr g810egua g84g7fgh gam73kff gaoy7z6f gbm9jy3z
gc99at8i gdv25i87 gfie6zjq gfo40quy gh7wmnpc gi5lxl87 gilq1m13 gjj93vzb gkk10y5q glh75z2x gllfdb09 gm82ecjs goh44vjm grjhgwpo grqenjil gw3txic5 gwpnb4rh gxhxj2a7 gyhtp9g7 gyk6f2hn
h0drnhet h1skx7u9 h40y4sak h8ulsgnu hbgg7kdj hf96wrbe hfppap38 hhfkz083 hho2wf0c hhx9juhh hi1qhq9j hlbyhdi1 hmp4auyu hmrvl9ct hmyussn2 hn7x7f4h hnx86mfe ho3aq8b8 ho8g5qyl hp96w0m2
hwfi7pv5 hyp239fl hzyvt7rf i0ig7n6z i0l4hs9j i17950mj i37pkr6s i4cr6c1e i5cd8jgs i6exuzz0 i6mo9665 i73cdarj i8gbo474 iaawebj8 igumqt22 ihch0dpe iijul8gn iked4kxa iloxnkx7 inkmwt2o
iq04ehyo iq1v4v2i iqvtqyfi it3ab2g9 ivryc8us ixgg2p2k ixnxi3uq j0aog3ji j2aes05m j2xgpiw3 j3g70758 j4k77cph j4mfyo7a j80flzib j8namk60 jaolcpdc jby9x4z9 jehgvyfh jgrhg0iu jl207a75
jlzk8zwg jnqah6iv jpwu4xp4 jqhlw14g jsw64i30 jt0pwodm jto6glck jwu4pzh3 jzur2r4y k1pl63le k2g3cws0 k2woxuc5 k3wq3nqh k6ggfiah k6yu8jxw k7n34rc8 k8xthcp1 kddcbkoz kds6jgbz keksc3xm
kfqc1ga3 khogeie4 kiqhmwsm kjid1pfb klgcojui ko0noivq koje1q4d kqnvrwll krh9uw9c krhp7ngb kt2vfrxp kt5x6qga kv35h187 kvnnbcyt l1l3yjus l43g2gaq l586qc84 l64d5qo5 l6shs12k l8e1paez
l9v9xk4l lc1dp8x5 leekxnrj leq1a0zy leysqer8 lfp5pbpt lhj3ko66 lhq6zhp3 lkbahirf lmj11uxt lobu0xok lt7jn7l9 ltfxvunr lulr9n09 lxfrywf2 lzk2nls7 m2mgcgt8 m4pg9gct m5hguyhi m5hho32k
mb8d019k mdccm5d2 mfpma9zg mfwasp0a mg1pomni mhiriizm mjequcqc mjmi2mmm mktmv2rx mkulqj0c moetkgog moj1bcg3 mpos5hpb mqrgsph8 msrvz9ot mwl53d2f mxknbyqz mziin1n1 n09hbach n0ae0xv0
n0belbb1 n0wllyjf n2jtd7un n4myn7fd n5v3fygx n65cga8i n7vxo1qq nckkan6m ncnnfefl ndoyzggt nfqwfkm9 ngupio5c nicv2gs0 nkkavh53 nmej9cmb nmhkpr6h nncwg854 nnr8hwjt np1unvdd npnaf3uf
nq51g12a nqt0evxa nsa2alww ntv5jlpl nwe9adwu nynta7p4 o06g2cxe o0bd47n8 o1p71hmh o2m7lkov o31pmrkm o3ruiz6i o4oj2su4 o5ufisuy o6mbjcwt o8iirevl obykaxcu odnjaaak oe2h8k30 oe6cxfl7
oexcn8g5 of0n9zi3 oj0qrjx9 oj6p7rf9 omb0ny0v oogrzx43 or10f621 os0rs2ji os1z9jgf oxvkpny9 ozvtgk0c p3psdgqt p61btsp3 p6os2k00 p7mq694e p8q2i5qo p9a4ic3u p9sxop8y p9vb7s0d paejyeju
pbo7x7jd pe0pkdfe pi6rps7l pkc90r80 pndbsp4w po7av32n prdqls6l ps5wxp3t puunuoem pwyiv3ab pxtegw2q pxua90kr pyq4dgt5 q11ilti1 q2j3vnlj q3ke88wm q4f3d5wx q4r40zo8 q5bbxfk3 q6rthp6t
q7c1pr0j q7hz2cww q8lptw1t q99rrq9v q9grv5hv q9k4gb7i qa1a3ndn qa255293 qahe4ayk qbhvd6v3 qbqty8ae qg3f3hlb qi3yqiwq qi6jo2xu qj0z657w qjhohkft qlcv8mho qmjbpy6t qmoikt2y qng3z5sf
qnlg6da0 qray222i qviebn4b qwcaayaw qxpbnrnh qy72h26h qzaoo5p4 r2h7es9m r2vr925h r3blwupi r4gpy2as r4x6hxfx r66ypdih r6dm6dgm r8s6mf66 rbdjdqr3 rbuhzfdj rf3lz3dt rf3wtjqt rf6093ct
rfk263ng rfo0rra7 rhp3t3n3 rii14yn2 rly492ln rppcb2ez rqdqmqru rrpf36cl ru7mjhn7 rvefgs2w rxixcj0w rxjgkabk s16g6zk8 s5aq72ml s7schfof sancabsw sbiq5r1d sf28xoxt sfwq81n0 sgr4r2nj
sk1lwb8u sperhc9b sr0dwxeo sti558dd su5xwxzc svk6gf8m svpu9f5d sxbdsodw syvd2bpc t08mr88z t17qx7jf t1e3k42w t5pfct6o t7lbtnc3 t7n8rvep t7p5rq11 t7tepw8b taechukv taqpd2b3 tc2jqthq
tel2mjpi tfa6xl7t tgdsym6i tglueos2 tjfw13m5 tk3672kv tk8ax0tz tkukm40u tldodbl9 tmu5jl85 tnlme5xg tow3qpme tpp3pwth tr78dzk3 tydemik0 u09yhfyx u20lpkgn u3hdwoba u59pmtzm u6qids19
u6u8yuna u7318xp2 u79buvpg ubbre9v2 udh0hjg7 udzq70oj ug8m7h6n uh6ku2ny uhibgg5e ujd8uzzq ujxpium8 ul53z8r9 umnjdggd ums6hz4t un0vreo9 unw9zrfp uprxbrb5 upz025qm uq4wpjwx us9h6xh2
utnzujy4 utu4cfg6 uy5ny5mw uyocmyt8 v1aghe9p v22ghl6h v31z0qm4 v3nn9o0t v4d027l4 v5p0pb5t v63agojk v6aa3pz1 v6vhtndr v70ohqx5 va2eewj4 vcy4gob0 vfjbbc7b vg6qpcgf vgwwasjm vhggeo4e
vibhe98a vjrqssrm vkp7tg3h vqfcch5a vshylk2l vu42kcdu vw0fl9pz vwmdhso1 vyf7k166 vyt4jvzb w039yfhu w0ot0kdi w1tap5hh w43uuis0 w4lugfsi w4zcggf0 w5md1w1j w6x8fmp7 w81e3c8j w9ycigd2
wd4fuz30 wdn11685 wdwrqe84 wsstrxs9 wv4gavta wvck13xl wxymrugp wybqf42l wypr12g1 x1aysw74 x4h38tly x6dehx6d x6ss0cci x82xcaf2 x9tirh01 x9wa7our xehkyd7o xj93ckfc xjohsl8w xlxagx7c
xp966pvk xps1vk6x xrk1sb14 xsjtk03g xuddqbgg xxjxxl23 y3rikwwu yax1ttp3 ycz9j4pj yew1mhuo yg2lsudy yi1a5s5f yi5y3yrl yi8moouw yik2p9u7 yjgj5xax ytxv6tpo yx397yy5 yx9568pc yxan0jl4
yy0c84b2 z2rk3n2n z2xmjav1 z5al9ow5 z6nzv38r z6rya5lu z75yjjll z7s9w3go zatmtijd zbb2rud7 zdfwwx6w ze99t1ap zie0jbkz zkye3itp zlrf41ic zp71dl1x zq7gyu20 zqwap8z5 zrodbzwz zrtbh28z
zse54st0 zusaexeu zxoa0d3i zxqbki6i
`).trim().split(/\s+/));
