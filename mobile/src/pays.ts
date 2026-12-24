import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { parseCountries, type Country } from '../../core/passeport.ts';
import countriesFile from '../../web/public/pays.txt';

// Noms des pays en français : le moteur JavaScript de l'app ne les connaît pas. Une entrée par code de web/public/pays.txt.
const NOMS = `ADAndorre
AEÉmirats arabes unis
AFAfghanistan
AGAntigua-et-Barbuda
AIAnguilla
ALAlbanie
AMArménie
AOAngola
AQAntarctique
ARArgentine
ASSamoa américaines
ATAutriche
AUAustralie
AWAruba
AXÎles Åland
AZAzerbaïdjan
BABosnie-Herzégovine
BBBarbade
BDBangladesh
BEBelgique
BFBurkina Faso
BGBulgarie
BHBahreïn
BIBurundi
BJBénin
BLSaint-Barthélemy
BMBermudes
BNBrunei
BOBolivie
BRBrésil
BSBahamas
BTBhoutan
BWBotswana
BYBiélorussie
BZBelize
CACanada
CDCongo-Kinshasa
CFRépublique centrafricaine
CGCongo-Brazzaville
CHSuisse
CICôte d’Ivoire
CKÎles Cook
CLChili
CMCameroun
CNChine
COColombie
CRCosta Rica
CUCuba
CVCap-Vert
CWCuraçao
CYChypre
CZTchéquie
DEAllemagne
DJDjibouti
DKDanemark
DMDominique
DORépublique dominicaine
DZAlgérie
ECÉquateur
EEEstonie
EGÉgypte
EHSahara occidental
ERÉrythrée
ESEspagne
ETÉthiopie
FIFinlande
FJFidji
FKÎles Malouines
FMMicronésie
FOÎles Féroé
FRFrance
GAGabon
GBRoyaume-Uni
GDGrenade
GEGéorgie
GGGuernesey
GHGhana
GLGroenland
GMGambie
GNGuinée
GQGuinée équatoriale
GRGrèce
GSGéorgie du Sud-et-les Îles Sandwich du Sud
GTGuatemala
GUGuam
GWGuinée-Bissau
GYGuyana
HKR.A.S. chinoise de Hong Kong
HMÎles Heard-et-MacDonald
HNHonduras
HRCroatie
HTHaïti
HUHongrie
IDIndonésie
IEIrlande
ILIsraël
IMÎle de Man
INInde
IOTerritoire britannique de l’océan Indien
IQIrak
IRIran
ISIslande
ITItalie
JEJersey
JMJamaïque
JOJordanie
JPJapon
KEKenya
KGKirghizstan
KHCambodge
KIKiribati
KMComores
KNSaint-Christophe-et-Niévès
KPCorée du Nord
KRCorée du Sud
KWKoweït
KYÎles Caïmans
KZKazakhstan
LALaos
LBLiban
LCSainte-Lucie
LILiechtenstein
LKSri Lanka
LRLiberia
LSLesotho
LTLituanie
LULuxembourg
LVLettonie
LYLibye
MAMaroc
MCMonaco
MDMoldavie
MEMonténégro
MFSaint-Martin
MGMadagascar
MHÎles Marshall
MKMacédoine du Nord
MLMali
MMMyanmar (Birmanie)
MNMongolie
MOR.A.S. chinoise de Macao
MPÎles Mariannes du Nord
MRMauritanie
MSMontserrat
MTMalte
MUMaurice
MVMaldives
MWMalawi
MXMexique
MYMalaisie
MZMozambique
NANamibie
NCNouvelle-Calédonie
NENiger
NFÎle Norfolk
NGNigeria
NINicaragua
NLPays-Bas
NONorvège
NPNépal
NRNauru
NUNiue
NZNouvelle-Zélande
OMOman
PAPanama
PEPérou
PFPolynésie française
PGPapouasie-Nouvelle-Guinée
PHPhilippines
PKPakistan
PLPologne
PMSaint-Pierre-et-Miquelon
PNÎles Pitcairn
PRPorto Rico
PSTerritoires palestiniens
PTPortugal
PWPalaos
PYParaguay
QAQatar
RORoumanie
RSSerbie
RURussie
RWRwanda
SAArabie saoudite
SBÎles Salomon
SCSeychelles
SDSoudan
SESuède
SGSingapour
SHSainte-Hélène
SISlovénie
SKSlovaquie
SLSierra Leone
SMSaint-Marin
SNSénégal
SOSomalie
SRSuriname
SSSoudan du Sud
STSao Tomé-et-Principe
SVSalvador
SXSaint-Martin (partie néerlandaise)
SYSyrie
SZEswatini
TCÎles Turques-et-Caïques
TDTchad
TFTerres australes françaises
TGTogo
THThaïlande
TJTadjikistan
TLTimor oriental
TMTurkménistan
TNTunisie
TOTonga
TRTurquie
TTTrinité-et-Tobago
TWTaïwan
TZTanzanie
UAUkraine
UGOuganda
USÉtats-Unis
UYUruguay
UZOuzbékistan
VAÉtat de la Cité du Vatican
VCSaint-Vincent-et-les Grenadines
VEVenezuela
VGÎles Vierges britanniques
VIÎles Vierges des États-Unis
VNViêt Nam
VUVanuatu
WFWallis-et-Futuna
WSSamoa
XKKosovo
YEYémen
ZAAfrique du Sud
ZMZambie
ZWZimbabwe`;
const parCode = new Map(NOMS.split('\n').map((l) => [l.slice(0, 2), l.slice(2)]));
/** Nom du pays en français, ou son code s'il est inconnu. */
export const countryName = (code: string): string => parCode.get(code) ?? code;

let countries: Promise<Country[]> | null = null;
/** Contours des pays, lus une fois. */
export const loadCountries = () => (countries ??= Asset.fromModule(countriesFile).downloadAsync().then((a) => new File(a.localUri!).text()).then(parseCountries).catch(() => { countries = null; return []; }));
