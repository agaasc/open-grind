import { fold } from "#lib/search/match.ts";
import { WEAK_NAMES, WORLD_NAMES } from "./world-names";

/** The most common ones, which are a name in small letters as well. */
const NAMES = `
aaron abbas abdul abdullah abel abraham adam adan adem adil adnan adonis adrian adriano
afonso agustin ahmad ahmed ahmet akis alan albert alberto albin alec alejandro aleksandar
aleksander aleksandr aleksis alekos alen alessandro alessio alex alexander alexandre alexandros
alexandru alexei alexis alfonso alfred alfredo ali alistair allan allen alvaro alvin amadeus
amin amir amit anastasios anastasis anders andersson andre andrea andreas andrei andrej andres
andrew andrey andrzej andy angel angelo angelos anibal anis antoine anton antonio antonis
antonios antony apostolis apostolos ardit arda aris aristos arjun arman armando armin arnaud
arnold aron arsen artem arthur artur arturo arvid asen ashley ashton athanasios athos augustin
august axel aydin ayman aziz babis baptiste barry bart bartek basil bastian bassam beau ben
benedict benjamin bengt benji benny benoit bernard bernardo bernd bert bertrand bilal bill billy
bjorn blake bob bobby bogdan boris brad bradley brandon brendan brent brett brian bruce bruno
bryan burak byron caleb callum calvin cameron can carl carlo carlos carsten casey casper cedric
cem cesar chad charalampos charis charles charlie chris christer christian christoph christophe
christopher christos cihan claes claude claudio claus clement clinton cody colin connor conor
conrad constantin constantinos corey cory costas craig cristian cristiano cristobal curtis cyril
damian damien damon dan daniel daniele daniil danilo danny dante darian dario darius darren
dave david davide dean deniz denis dennis derek desmond devin diego dieter dimitar dimitri
dimitrios dimitris dimos dino dion dionisis dionysis dirk domenico dominic dominik dominique
donald dragan duncan dusan dustin dylan eddie eddy edgar edi edmund eduard eduardo edvin edward
edwin efthimis eirik elias eliott elio elliot elliott elton emanuel emanuele emil emiliano
emilio emir emmanuel emre enrico enrique enzo erdem eren eric erich erik ernesto ernst erwin
esteban ethan etienne eugene evan evangelos evgeni evgeny fabian fabien fabio fabrice fabrizio
fadi faisal farid federico felipe felix ferdinand ferhat fernando filip filipe filippo filippos
finn florian florin fotis francesco francis francisco franco francois frank frans franz fred
freddie freddy frederic frederick frederik fredrik fritz furkan gabriel gabriele gareth gary
gaspar gavin geert gennaro geoff geoffrey george georg georges georgi georgios gerald gerard
gerardo gerasimos gerry gert giacomo gian gianluca gianni giannis gil gilbert gilles giorgio
giorgos giovanni giulio giuseppe glenn goncalo goran gordon gorka graham grant greg gregor
gregory grigoris grzegorz guido guilherme guillaume guillermo gunnar gunther gustaf gustav
gustavo guy hakan hakim hamid hampus hamza hannes hans harald haris harold haroun harris harry
harvey hasan hassan hector hendrik henri henrik henrique henry herbert hermann hernan hicham
hugo humberto hussein ian ibrahim ignacio igor ilias ilya imran iason ioannis ioan ion isaac
isak ismael ismail ivan ivar ivo jack jackson jacob jacques jaime jake jakob jakub jamal james
jamie jan janis janne jannis jared jari jason jasper javier jay jean jeff jeffrey jens jeremy
jeroen jerome jerry jesper jesse jesus jim jimmy joachim joakim joao joaquin joe joel johan
johannes john johnny jon jonas jonathan jordan jordi jorge jorgen jose josef joseph josh joshua
josue juan juha jukka jules julian julien julio junior jurgen justin kai kamil karim karl karol
kaspar keith ken kenan kenneth kent kerem kevin khaled khalid kieran kim kimon kiriakos kjell
klaus konrad konstantin konstantinos kostas kostis kris kristian kristof kristoffer kristofer
krzysztof kurt kyle kyriakos lambros lars lasse laurent laurence lazaros lee leif leo leon
leonard leonardo leonidas leroy levent levi lewis lefteris liam linus lionel lorenzo lorenz
louis louka loukas luc luca lucas lucian luciano ludvig ludwig luigi luis luiz lukas lukasz luke
maciej mads magnus mahmoud makis malcolm malik mansour manolis manos manuel marc marcel marcello
marcelo marcin marco marcos marcus marek mariano marin marino marinos mario marios marius marko
markos markus marlon martin martti marvin massimo mateo mateus mateusz mathias mathieu matias
matteo matthew matthias matthieu matti matt mats mattias maurice mauricio maurizio mauro max
maxim maxime maximilian mehdi mehmet menelaos mert michael michail michal michalis michel
michele mickael miguel mihai mihail mikael mike mikhail mikkel mikko milan milos miltos
minas miro miroslav mirko mitch mitchell mohamed mohammad mohammed moritz morten mostafa
murat mustafa nabil nassim nathan nathaniel nasos nasser neil nelson nestor nicholas nick nicklas
nico nicola nicolaj nicolas nicolo niels nigel nik nikita niklas niko nikodimos nikola nikolai
nikolaos nikolas nikolay nikos nils noah noel nuno odysseas okan olaf ole oleg oleksandr oliver
olivier olle olof omar omer onur orestis orhan oscar oskar osman oswaldo otto owen ozan pablo
pantelis paolo panos panagiotis paris pascal pasquale patric patrice patricio patrick patrik
paul paulo pavel pavlos pawel pedro pelle per periklis perry peter petar petr petros petter phil
philip philipp philippe phillip pierre pieter pietro piotr pontus prodromos quentin radek radu
rafael rafail rafal ralf ralph ramon ramy randy raoul raphael rasmus raul ray raymond reza remi
renato rene ricardo riccardo richard rick rickard rico rikard riki rob robbie robert roberto
robin rocco rodrigo roger roland rolf roman romain ron ronald ronny rory ross roy ruben rui
rune russell rustam ryan sakis salim salvador salvatore sam sami samir samuel sander sandro
santiago sascha savvas scott sean sebastian sebastien selim serge sergei sergej sergey sergio
serkan seth shane shaun shawn sid silvio simon simone sinan sokratis soren sotiris spencer
spiros spyridon spyros stamatis stan stathis stavros stefan stefano stefanos stelios sten stephan
stephane stephen steve steven stewart stuart sven svante symeon taha takis tarek tariq tasos
ted teo terry thanasis thanos themis theo theodor theodore theodoros theodosis theofilos thiago
thibault thierry thijs thodoris thomas thor thorsten tiago tibor tim timo timothy timur tino
titos tobias tobi toby todd tolga tom tomas tomasz tomaz tommaso tommy toni tony torbjorn
torsten travis trevor tristan tuomas tyler ugo ugur ulf ulrich umut uwe vagelis valentin
valentino valerio vangelis vasil vasilis vasileios vassilis victor vicente viktor vilhelm ville
vincent vincenzo vinicius vito vittorio vlad vladimir volkan walter warren wayne werner wesley
wilhelm will william willem wim wojciech wolfgang xavier yann yannick yannis yanis yasin yassine
yiannis yiorgos yorgos youssef yusuf yves zac zach zachary zafer zak zane zdenek zoltan
αγγελος αγησιλαος αθανασιος αιμιλιος ακης αλεξανδρος αλεξης αλεκος αλκης αναστασιος αναστασης
ανδρεας ανεστης αντωνης αντωνιος αποστολης αποστολος αργυρης αρης αριστειδης αριστος αρτεμης
αχιλλεας βαγγελης βασιλης βασιλειος βλασης γεωργιος γερασιμος γιαννης γιωργος γκικας γρηγορης
δημητρης δημητριος δημος διονυσης ερμης ευαγγελος ευθυμης ευριπιδης ηλιας ηρακλης θανασης θανος
θεμης θεμιστοκλης θεοδωρος θεοδοσης θεοφιλος θοδωρης θωμας ιακωβος ιασονας ιασων ιωαννης ιωσηφ
κιμωνας κοσμας κυριακος κωνσταντινος κωστας κωστης λαζαρος λαμπρος λεανδρος λευτερης λεωνιδας
λουκας μακης μανωλης μανος μαριος μαρινος μαρκος ματθαιος μενελαος μηνας μιλτος μιχαλης μιχαηλ
νασος νεκταριος νεστορας νικηφορος νικολαος νικολας νικος ξενοφωντας οδυσσεας ορεστης παναγιωτης
πανος παντελης παρης παυλος περικλης πετρος προδρομος ραφαηλ σακης σαββας σπυριδων σπυρος
σταθης σταματης σταυρος στελιος στεφανος στρατος σωκρατης σωτηρης τακης τασος τιμος τιτος τρυφωνας
φανης φιλιππος φοιβος φωτης χαρης χαραλαμπος χρηστος χριστοφορος χριστος
`;

/** Also another word or a place, so in small letters they prove nothing. */
const WORDS = `
angel august axel basil beau bill can carl chad chance dean dion ernest frank grant guy ion
jay jesus jordan junior kent lee mark max may miles minas noel pat per paris ray reza rob
rock roman romain san sid stan thor tino victor ville will wim αρης ηλιας
`;

/** Letters that stay as they are without their accents. */
const PLAIN: Record<string, string> = {
	...{ ø: "o", ł: "l", đ: "d", ð: "d", þ: "th" },
	...{ æ: "ae", œ: "oe", ß: "ss", ı: "i", ə: "e" },
};
const plain = (word: string): string =>
	fold(word).replace(/[øłđðþæœßıə]/gu, (letter) => PLAIN[letter] ?? letter);

const list = (names: string): string[] => names.trim().split(/\s+/);
const read = (names: string): ReadonlySet<string> =>
	new Set(list(names).map(fold));

let names: ReadonlySet<string> | null = null;
let words: ReadonlySet<string> | null = null;
let world: ReadonlySet<string> | null = null;
let weak: ReadonlySet<string> | null = null;

/** “Ji-hoon” and “Jean-Luc” are known by their parts. */
const isIn = (names: ReadonlySet<string>, word: string): boolean =>
	names.has(word) ||
	(word.includes("-") && word.split("-").every((part) => names.has(part)));

const GREEK = /^[\u0370-\u03ff\u1f00-\u1fff]+$/u;

/** Greek changes the end of a name when it is not the subject. */
const asSubject = (word: string): string[] =>
	GREEK.test(word) && !/[ςσ]$/u.test(word)
		? [word, `${word}ς`, word.replace(/[εέ]$/u, "ος")]
		: [word];

/** Null when it is no first name that is known here. */
export function firstName(
	word: string,
): { name: string; ambiguous: boolean; weak: boolean } | null {
	names ??= read(NAMES);
	words ??= read(WORDS);
	const known = names;
	const name = asSubject(word).find(
		(one) => known.has(fold(one)) || known.has(plain(one)),
	);
	if (name !== undefined)
		return { name, ambiguous: words.has(fold(name)), weak: false };
	world ??= new Set(list(WORLD_NAMES));
	weak ??= new Set(list(WEAK_NAMES));
	const folded = plain(word);
	if (isIn(world, folded) || isIn(world, folded.replaceAll("-", "")))
		return { name: word, ambiguous: true, weak: false };
	return isIn(weak, folded)
		? { name: word, ambiguous: true, weak: true }
		: null;
}
