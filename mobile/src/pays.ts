import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { parseCountries, type Country } from '../../core/passeport.ts';
import { LANG } from '../../core/langue.ts';
import countriesFile from '../../web/public/pays.txt';

// Noms des pays : le moteur JavaScript de l'app ne les connaît pas. Une entrée par code de web/public/pays.txt.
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
const NAMES = `ADAndorra
AEUnited Arab Emirates
AFAfghanistan
AGAntigua & Barbuda
AIAnguilla
ALAlbania
AMArmenia
AOAngola
AQAntarctica
ARArgentina
ASAmerican Samoa
ATAustria
AUAustralia
AWAruba
AXÅland Islands
AZAzerbaijan
BABosnia & Herzegovina
BBBarbados
BDBangladesh
BEBelgium
BFBurkina Faso
BGBulgaria
BHBahrain
BIBurundi
BJBenin
BLSt. Barthélemy
BMBermuda
BNBrunei
BOBolivia
BRBrazil
BSBahamas
BTBhutan
BWBotswana
BYBelarus
BZBelize
CACanada
CDCongo - Kinshasa
CFCentral African Republic
CGCongo - Brazzaville
CHSwitzerland
CICôte d’Ivoire
CKCook Islands
CLChile
CMCameroon
CNChina
COColombia
CRCosta Rica
CUCuba
CVCape Verde
CWCuraçao
CYCyprus
CZCzechia
DEGermany
DJDjibouti
DKDenmark
DMDominica
DODominican Republic
DZAlgeria
ECEcuador
EEEstonia
EGEgypt
EHWestern Sahara
EREritrea
ESSpain
ETEthiopia
FIFinland
FJFiji
FKFalkland Islands
FMMicronesia
FOFaroe Islands
FRFrance
GAGabon
GBUnited Kingdom
GDGrenada
GEGeorgia
GGGuernsey
GHGhana
GLGreenland
GMGambia
GNGuinea
GQEquatorial Guinea
GRGreece
GSSouth Georgia & South Sandwich Islands
GTGuatemala
GUGuam
GWGuinea-Bissau
GYGuyana
HKHong Kong SAR China
HMHeard & McDonald Islands
HNHonduras
HRCroatia
HTHaiti
HUHungary
IDIndonesia
IEIreland
ILIsrael
IMIsle of Man
INIndia
IOBritish Indian Ocean Territory
IQIraq
IRIran
ISIceland
ITItaly
JEJersey
JMJamaica
JOJordan
JPJapan
KEKenya
KGKyrgyzstan
KHCambodia
KIKiribati
KMComoros
KNSt. Kitts & Nevis
KPNorth Korea
KRSouth Korea
KWKuwait
KYCayman Islands
KZKazakhstan
LALaos
LBLebanon
LCSt. Lucia
LILiechtenstein
LKSri Lanka
LRLiberia
LSLesotho
LTLithuania
LULuxembourg
LVLatvia
LYLibya
MAMorocco
MCMonaco
MDMoldova
MEMontenegro
MFSt. Martin
MGMadagascar
MHMarshall Islands
MKNorth Macedonia
MLMali
MMMyanmar (Burma)
MNMongolia
MOMacao SAR China
MPNorthern Mariana Islands
MRMauritania
MSMontserrat
MTMalta
MUMauritius
MVMaldives
MWMalawi
MXMexico
MYMalaysia
MZMozambique
NANamibia
NCNew Caledonia
NENiger
NFNorfolk Island
NGNigeria
NINicaragua
NLNetherlands
NONorway
NPNepal
NRNauru
NUNiue
NZNew Zealand
OMOman
PAPanama
PEPeru
PFFrench Polynesia
PGPapua New Guinea
PHPhilippines
PKPakistan
PLPoland
PMSt. Pierre & Miquelon
PNPitcairn Islands
PRPuerto Rico
PSPalestinian Territories
PTPortugal
PWPalau
PYParaguay
QAQatar
RORomania
RSSerbia
RURussia
RWRwanda
SASaudi Arabia
SBSolomon Islands
SCSeychelles
SDSudan
SESweden
SGSingapore
SHSt. Helena
SISlovenia
SKSlovakia
SLSierra Leone
SMSan Marino
SNSenegal
SOSomalia
SRSuriname
SSSouth Sudan
STSão Tomé & Príncipe
SVEl Salvador
SXSint Maarten
SYSyria
SZEswatini
TCTurks & Caicos Islands
TDChad
TFFrench Southern Territories
TGTogo
THThailand
TJTajikistan
TLTimor-Leste
TMTurkmenistan
TNTunisia
TOTonga
TRTürkiye
TTTrinidad & Tobago
TWTaiwan
TZTanzania
UAUkraine
UGUganda
USUnited States
UYUruguay
UZUzbekistan
VAVatican City
VCSt. Vincent & Grenadines
VEVenezuela
VGBritish Virgin Islands
VIU.S. Virgin Islands
VNVietnam
VUVanuatu
WFWallis & Futuna
WSSamoa
XKKosovo
YEYemen
ZASouth Africa
ZMZambia
ZWZimbabwe`;
const parCode = new Map((LANG === 'fr' ? NOMS : NAMES).split('\n').map((l) => [l.slice(0, 2), l.slice(2)]));
/** Nom du pays dans la langue de l'app, ou son code s'il est inconnu. */
export const countryName = (code: string): string => parCode.get(code) ?? code;

let countries: Promise<Country[]> | null = null;
/** Contours des pays, lus une fois. */
export const loadCountries = () => (countries ??= Asset.fromModule(countriesFile).downloadAsync().then((a) => new File(a.localUri!).text()).then(parseCountries).catch(() => { countries = null; return []; }));
