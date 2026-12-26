/* ══════════════════════════════════════════════════════════════════════════
   VAMONOS TENNIS — Les choix qui ont des suites, et les fins de carrière

   Chaque événement ci-dessous répond à une marque (« flag ») laissée par un choix
   plus ancien. cond.flag : la marque attendue (ou une liste : l'une d'elles suffit) ;
   cond.delai : nombre d'années depuis le choix ; cond.derniere : seulement pendant la
   dernière saison annoncée ; cond.argent : il faut au moins cette somme (M€).
   Le poids est élevé : une suite attendue passe devant une anecdote.

   Pour ajouter une suite : une entrée de plus dans SUITES, et sa traduction.
   ══════════════════════════════════════════════════════════════════════════ */

const SUITES = [

/* ── L'académie ── */
{ id:'su_academie', cat:"Reconversion", icon:'🏫', w:120, cond:{ flag:'academy', delai:1 },
  text:"L'académie a un an. Le comptable annonce une perte de 180 000 € et votre directeur sportif propose de doubler les tarifs. Dehors, un gamin de douze ans frappe contre le mur depuis deux heures.",
  options:[
    { label:"Doubler les tarifs", hint:"Rentable", outcomes:[
      { weight:60, text:"Les comptes remontent. Le gamin du mur, lui, ne s'est pas réinscrit.", fx:{ money:0.15, mor:-6 } },
      { weight:40, text:"La moitié des familles partent en septembre. La perte double aussi.", fx:{ money:-0.12, rep:-4 } } ]},
    { label:"Créer des bourses, de votre poche", hint:"Long terme", outcomes:[
      { weight:100, text:"Douze bourses, douze enfants, une ligne rouge de plus au bilan. Le gamin du mur a eu la première.", fx:{ money:-0.10, rep:6, mor:10, flag:'bourses' } } ]},
    { label:"Passer la main", hint:"Raisonnable", outcomes:[
      { weight:100, text:"Vous gardez votre nom sur la façade et rien d'autre. Ça repose plus que vous ne l'auriez cru.", fx:{ money:0.05, form:6 } } ]}
  ]},
{ id:'su_bourses', cat:"Reconversion", icon:'🧱', w:140, cond:{ flag:'bourses', delai:4 },
  text:"Dans les qualifications d'un Grand Chelem, un nom que vous connaissez : le gamin qui frappait contre le mur. Il a dix-sept ans, et votre revers.",
  options:[
    { label:"Aller le voir jouer", hint:"Humain", outcomes:[
      { weight:100, text:"Défaite en trois sets. À la fin, il vous cherche des yeux, pas pour s'excuser : pour savoir si vous aviez vu.", fx:{ mor:14, rep:3 } } ]},
    { label:"Lui écrire, sans y aller", hint:"Discret", outcomes:[
      { weight:100, text:"Il répond six heures plus tard : « Merci. J'ai perdu. Je retourne au mur. »", fx:{ mor:7, men:1 } } ]}
  ]},

/* ── Le rival ── */
{ id:'su_haine_double', cat:"Rivalité", icon:'🎭', w:120, cond:{ flag:'rival_haine', delai:1 },
  text:"Tirage au sort d'un gala de charité : {rival} est dans votre équipe de double. Les organisateurs trouvent l'idée merveilleuse.",
  options:[
    { label:"Jouer le jeu", hint:"Pro", outcomes:[
      { weight:55, text:"Vous gagnez sans échanger un mot. Les photos sont superbes : deux sourires, un mètre d'écart.", fx:{ rep:5, money:0.01 } },
      { weight:45, text:"Au troisième jeu, vous partez tous les deux sur la même balle. Personne ne dit pardon. La vidéo fait deux millions de vues.", fx:{ rep:7, mor:-5 } } ]},
    { label:"Demander quelqu'un d'autre", hint:"Risqué", outcomes:[
      { weight:100, text:"La demande fuite avant la fin du déjeuner. {rival} affirme ne pas être au courant, avec un plaisir visible.", fx:{ rep:-4, clutchRival:2 } } ]},
    { label:"Lui parler, enfin", hint:"Courageux", outcomes:[
      { weight:55, text:"Dix minutes derrière les vestiaires. Vous ne serez pas proches. Mais vous pourrez vous serrer la main.", fx:{ mor:8, flag:'rival_paix' } },
      { weight:45, text:"{rival} écoute jusqu'au bout, puis vous rappelle la date exacte du jour où vous n'avez rien fait.", fx:{ mor:-8, men:1 } } ]}
  ]},
{ id:'su_haine_micro', cat:"Rivalité", icon:'🎙️', w:110, cond:{ flag:'rival_haine', noFlag:'rival_paix', delai:3 },
  text:"{rival} dit devant un micro ouvert que vous n'avez « jamais gagné un match important quand il le fallait ». La phrase tourne en boucle depuis ce matin.",
  options:[
    { label:"Répondre sur le court", hint:"Classe", outcomes:[
      { weight:100, text:"Vous ne dites rien. Vous découpez la phrase et vous la scotchez dans votre sac, côté raquettes.", fx:{ clutchRival:5, disc:3 } } ]},
    { label:"Répondre au micro", hint:"Médiatique", outcomes:[
      { weight:50, text:"Votre réplique est meilleure que la sienne. Pendant une semaine, on parle plus de vos phrases que de vos matchs.", fx:{ rep:7, men:-1 } },
      { weight:50, text:"Vous aviez préparé une phrase. Vous en dites une autre. C'est celle-là qu'on retient.", fx:{ rep:-5, mor:-6 } } ]}
  ]},
{ id:'su_respect', cat:"Rivalité", icon:'🤝', w:110, cond:{ flag:'rival_respect', delai:2 },
  text:"Vous êtes au sol depuis dix minutes, la cheville grosse comme un melon. La première personne à passer le filet n'est pas le kiné : c'est {rival}.",
  options:[
    { label:"Accepter la main tendue", hint:"Sûr", outcomes:[
      { weight:100, text:"{rival} vous soutient jusqu'à la chaise, sans un regard pour les caméras. Le stade applaudit quelque chose qui n'est pas un point.", fx:{ mor:10, rep:4, inj:2 } } ]},
    { label:"Reprendre le match", hint:"Risqué", outcomes:[
      { weight:50, text:"Vous finissez sur une jambe, et vous gagnez. {rival} vous attend au vestiaire avec un sac de glace.", fx:{ mor:14, body:-6 } },
      { weight:50, text:"Vous tenez quatre jeux. Le kiné n'a même pas la force de vous disputer.", fx:{ inj:5, mor:-3 } } ]}
  ]},

/* ── Le mécène ── */
{ id:'su_mecene', cat:"Médias", icon:'🕸️', w:120, cond:{ flag:'mecene', delai:2 },
  text:"Le premier des trois courts que vous avez financés a perdu son filet. La mairie ne répond plus, et quarante enfants jouent avec une corde à linge.",
  options:[
    { label:"Y retourner en personne", hint:"Humain", outcomes:[
      { weight:100, text:"Vous arrivez avec un filet, une perceuse et personne pour filmer. La corde à linge reste accrochée au grillage, en souvenir.", fx:{ money:-0.01, mor:12, rep:3, form:-3 } } ]},
    { label:"En parler publiquement", hint:"Médiatique", outcomes:[
      { weight:60, text:"La mairie retrouve son téléphone en quarante-huit heures. Le filet aussi.", fx:{ rep:6, mor:4 } },
      { weight:40, text:"La mairie publie un communiqué de trois pages. Le filet n'y figure pas.", fx:{ rep:2, mor:-4 } } ]}
  ]},
{ id:'su_mecene_top100', cat:"Médias", icon:'🌱', w:120, cond:{ flag:'mecene', delai:6 },
  text:"Une joueuse de dix-neuf ans entre dans le top 100. On lui demande où elle a commencé. Elle cite un court en béton, un quartier, et votre nom.",
  options:[
    { label:"L'appeler", hint:"Humain", outcomes:[
      { weight:100, text:"Elle décroche en pensant à une blague. Vous parlez deux heures. Elle veut surtout savoir comment on dort la veille.", fx:{ mor:14, rep:5, men:1 } } ]},
    { label:"Garder ça pour vous", hint:"Discret", outcomes:[
      { weight:100, text:"Vous repassez l'interview trois fois. C'est ce que vous aurez gagné de plus durable, et ça ne tient sur aucune étagère.", fx:{ mor:18 } } ]}
  ]},

/* ── L'arnaque ── */
{ id:'su_arnaque', cat:"Argent", icon:'⚖️', w:120, cond:{ flag:'arnaque', delai:1 },
  text:"Le procès du conseiller « sans aucun risque » s'ouvre à 9 heures. Quinze joueurs sont cités, vous êtes le septième nom de la liste. C'est la semaine d'un tournoi.",
  options:[
    { label:"Témoigner", hint:"Courageux", outcomes:[
      { weight:60, text:"Il est condamné. On vous rend onze pour cent de la somme : le rendement promis, finalement.", fx:{ money:0.04, mor:6, form:-5 } },
      { weight:40, text:"Audience reportée deux fois. Vous aurez vu du pays, et surtout des couloirs.", fx:{ form:-8, mor:-4 } } ]},
    { label:"Accepter l'arrangement discret", hint:"Sûr", outcomes:[
      { weight:100, text:"Un chèque, une clause de silence, une signature. Vous ne savez toujours pas lire un contrat, mais vous savez maintenant qu'il faut le faire lire.", fx:{ money:0.06, men:1 } } ]},
    { label:"Jouer le tournoi", hint:"Rationnel", outcomes:[
      { weight:100, text:"À chaque changement de côté, vous recalculez de tête ce que vous avez perdu. C'est très mauvais pour le revers.", fx:{ mor:-5, bh:-1, form:4 } } ]}
  ]},

/* ── L'école, le plan B ── */
{ id:'su_prof', cat:"Vie perso", icon:'🎟️', w:160, cond:{ flag:'promesse_prof', delai:3, rMax:104 },
  text:"Un courrier vous attend au vestiaire d'un Grand Chelem. C'est votre professeur principal : « J'avais noté la date. Vous me devez une place en tribune. »",
  options:[
    { label:"Lui envoyer le billet et le train", hint:"Classe", outcomes:[
      { weight:100, text:"Il arrive en cravate, avec des fiches. À la fin du match, il vous rend votre copie : « Assez bien. Peut mieux faire sur la seconde balle. »", fx:{ mor:15, srv:1, flag:'prof_venu' } } ]},
    { label:"L'installer dans votre box", hint:"Humain", outcomes:[
      { weight:55, text:"Il reprend votre entraîneur sur un accord du participe. Tout le box est sous tension. Vous, vous jouez en souriant.", fx:{ mor:12, form:4, flag:'prof_venu' } },
      { weight:45, text:"Il a si peur qu'il suit le match entre ses doigts. Vous aussi, un peu.", fx:{ mor:8, flag:'prof_venu' } } ]}
  ]},
{ id:'su_planb', cat:"Mental", icon:'❔', w:90, cond:{ flag:'no_planb', delai:3, aMin:22 },
  text:"Contrôle antidopage, trois heures d'attente. L'infirmier demande ce que vous feriez si vous ne jouiez pas. Vous cherchez. Vous cherchez encore.",
  options:[
    { label:"S'inscrire à une formation", hint:"Long terme", outcomes:[
      { weight:100, text:"Droit du sport, à distance. Vous révisez dans les avions, et vous finissez par corriger votre propre contrat de sponsor.", fx:{ men:2, mor:6, money:0.01, flag:'diplome' } } ]},
    { label:"Répondre « rien »", hint:"Honnête", outcomes:[
      { weight:100, text:"Il note autre chose sur sa feuille. Vous repensez à ce « rien » tout l'après-midi, puis vous allez frapper deux heures.", fx:{ f:1, mor:-4 } } ]}
  ]},
{ id:'su_diplome', cat:"Vie perso", icon:'🎓', w:90, cond:{ flag:'diplome', delai:3 },
  text:"Votre ancienne école vous demande de remettre les diplômes. Le directeur présente votre parcours : trois pages sur le tennis, une ligne sur vos études. Vous aviez demandé l'inverse.",
  options:[
    { label:"Improviser un discours", hint:"Risqué", outcomes:[
      { weight:60, text:"Vous parlez dix minutes des points perdus. C'est le discours le plus applaudi depuis celui du cuisinier.", fx:{ rep:5, mor:8 } },
      { weight:40, text:"Vous oubliez la fin. Trois cents élèves la trouvent à votre place.", fx:{ mor:6 } } ]},
    { label:"Répondre aux questions, c'est tout", hint:"Honnête", outcomes:[
      { weight:100, text:"Un élève demande si vous regrettez quelque chose. Vous répondez non trop vite, puis vous y réfléchissez jusqu'au parking.", fx:{ men:2 } } ]}
  ]},

/* ── L'équipe, la famille ── */
{ id:'su_coach_loyal', cat:"Équipe", icon:'🧢', w:120, cond:{ flag:'coach_loyal', delai:3, rMax:200 },
  text:"Un joueur du top 10 offre à votre entraîneur le double de ce que vous le payez. Votre entraîneur vous le dit lui-même, en ramassant les balles.",
  options:[
    { label:"S'aligner sur l'offre", hint:"Cher", outcomes:[
      { weight:100, text:"Vous signez le même chiffre. Il ne regarde pas la feuille : il demande à quelle heure on commence demain.", fx:{ money:-0.04, mor:8, f:1 } } ]},
    { label:"Le laisser choisir", hint:"Humain", outcomes:[
      { weight:75, text:"Il reste. Il vous rappelle un hiver où le compte était vide et où personne n'avait parlé de partir.", fx:{ mor:12, m:2 } },
      { weight:25, text:"Il part, et il a raison. Il vous laisse son carnet : des années de notes, et votre nom à chaque page.", fx:{ mor:-10, f:2, m:1 } } ]}
  ]},
{ id:'su_pere', cat:"Équipe", icon:'🧢', w:130, cond:{ flag:'father_out', delai:2 },
  text:"Votre père est dans les tribunes. Tout en haut, côté soleil, sous une casquette qu'il croit discrète. Vous ne vous êtes presque plus parlé depuis qu'il n'est plus votre entraîneur.",
  options:[
    { label:"Aller le voir après le match", hint:"Courageux", outcomes:[
      { weight:65, text:"Il dit que vous preniez la balle trop tard. Puis il vous prend dans ses bras. Dans cet ordre-là, c'est bien lui.", fx:{ mor:16, ret:1, flag:'pere_paix' } },
      { weight:35, text:"Le temps de signer trois autographes, la place est vide. Il reste la casquette, posée sur le siège.", fx:{ mor:-6, men:1 } } ]},
    { label:"Jouer sans lever les yeux", hint:"Pro", outcomes:[
      { weight:100, text:"Vous gagnez sans regarder là-haut une seule fois. Le soir, un message : « Beau revers. » Vous répondez le lendemain.", fx:{ mor:5, form:3 } } ]}
  ]},
{ id:'su_pere_reste', cat:"Équipe", icon:'📓', w:110, cond:{ flag:'father_forever', delai:3 },
  text:"Votre père oublie deux fois le nom de votre adversaire pendant la causerie. Il en rit. Pas vous.",
  options:[
    { label:"Engager quelqu'un pour l'épauler", hint:"Raisonnable", outcomes:[
      { weight:100, text:"Il appelle le nouveau « le stagiaire » pendant six mois. Puis il lui confie le panier de balles, et vous comprenez ce que ça veut dire.", fx:{ money:-0.01, f:2, mor:4 } } ]},
    { label:"Ne rien dire, et noter à sa place", hint:"Humain", outcomes:[
      { weight:100, text:"C'est vous qui tenez son carnet, maintenant. Vous écrivez ce qu'il aurait écrit. C'est la meilleure leçon de tactique de votre vie.", fx:{ ret:1, m:2, mor:-4 } } ]}
  ]},
{ id:'su_maison', cat:"Argent", icon:'🏠', w:150, cond:{ flag:'dette_famille', noFlag:'dette_payee', delai:4, argent:0.45 },
  text:"La maison que vos parents avaient vendue pour payer vos saisons est de nouveau à vendre. L'annonce précise : « garage à rafraîchir, traces de balles sur le mur ».",
  options:[
    { label:"La racheter", hint:"Cher", outcomes:[
      { weight:100, text:"Vous posez les clés sur la table de la cuisine. Personne ne dit rien pendant longtemps. Le mur du garage ne sera jamais repeint.", fx:{ money:-0.28, mor:25, m:2, flag:'dette_payee' } } ]},
    { label:"Rembourser la somme, simplement", hint:"Raisonnable", outcomes:[
      { weight:100, text:"Virement effectué, intérêts compris. Votre mère vous renvoie la moitié. Vous la lui renvoyez. Ça dure depuis.", fx:{ money:-0.08, mor:12, flag:'dette_rendue' } } ]}
  ]},
{ id:'su_epargne', cat:"Vie perso", icon:'💐', w:120, cond:{ flag:'family_debt', delai:3, argent:0.10 },
  text:"Vos parents fêtent leur anniversaire de mariage dans la salle des fêtes. Ils ont refait les comptes trois soirs de suite. Leur épargne, c'est vous qui l'avez dépensée, à vos débuts.",
  options:[
    { label:"Tout payer, et le dire", hint:"Franc", outcomes:[
      { weight:60, text:"Votre père refuse, puis accepte, puis fait un discours. Vous regrettez d'avoir aussi payé le micro.", fx:{ money:-0.02, mor:14 } },
      { weight:40, text:"Votre père prend mal le mot « rembourser ». On ne parle plus que du fromage jusqu'au dessert.", fx:{ money:-0.02, mor:2 } } ]},
    { label:"Régler la note en douce", hint:"Discret", outcomes:[
      { weight:100, text:"Le traiteur vend la mèche au moment du café. Votre mère vous cherche du regard à travers toute la salle.", fx:{ money:-0.02, mor:16 } } ]}
  ]},

/* ── Le vestiaire, la presse ── */
{ id:'su_junior', cat:"Vestiaire", icon:'✍️', w:130, cond:{ flag:'nemesis_kid', delai:2 },
  text:"Le junior à qui vous aviez signé un autographe en regardant ailleurs est classé juste devant vous. En conférence de presse, il raconte l'histoire. En entier.",
  options:[
    { label:"Lui proposer un entraînement", hint:"Classe", outcomes:[
      { weight:100, text:"Deux heures de fond de court. À la fin, il sort le vieux papier de son sac : « On n'arrive même pas à lire votre nom. »", fx:{ ret:1, mor:8, rep:4 } } ]},
    { label:"Raconter votre version", hint:"Médiatique", outcomes:[
      { weight:50, text:"Votre version est plus drôle. La sienne est plus vraie.", fx:{ rep:3, mor:-2 } },
      { weight:50, text:"Personne ne réclamait une deuxième version.", fx:{ rep:-4 } } ]}
  ]},
{ id:'su_presse', cat:"Médias", icon:'📕', w:120, cond:{ flag:'presse_hostile', delai:2 },
  text:"Le journaliste que vous aviez mouché en conférence de presse publie un livre sur vous. Trois cent douze pages. Le chapitre 9 s'intitule « Fin de cycle ».",
  options:[
    { label:"Le lire", hint:"Honnête", outcomes:[
      { weight:100, text:"C'est précis, injuste et bien écrit. Vous corrigez deux dates au crayon, et vous gardez le livre.", fx:{ men:2, mor:-4 } } ]},
    { label:"L'inviter à déjeuner", hint:"Risqué", outcomes:[
      { weight:60, text:"Il pose enfin les bonnes questions. L'édition de poche aura un chapitre de plus.", fx:{ rep:7, mor:5 } },
      { weight:40, text:"Il vient avec un dictaphone, vous avec de la rancune. L'addition est partagée au centime près.", fx:{ rep:-2, mor:-2 } } ]},
    { label:"Envoyer l'avocat", hint:"Cher", outcomes:[
      { weight:100, text:"Le livre est retiré trois jours, puis réimprimé avec un bandeau : « Le livre qu'on a voulu interdire ».", fx:{ rep:-5, money:-0.015 } } ]}
  ]},
{ id:'su_syndicat', cat:"Fédération", icon:'✊', w:110, cond:{ flag:['syndicat','atp_council'], delai:1 },
  text:"Grève ou pas grève ? Les joueurs votent ce soir, à la veille d'un grand tournoi. Le micro siffle, et les deux camps citent déjà votre nom.",
  options:[
    { label:"Défendre la grève", hint:"Risqué", outcomes:[
      { weight:50, text:"Adoptée. Douze heures plus tard, le tournoi cède sur les primes des premiers tours. Personne n'a frappé une balle.", fx:{ rep:10, disc:-5, mor:8 } },
      { weight:50, text:"Rejetée à onze voix près. Le lendemain, vous jouez devant un directeur de tournoi qui n'applaudit pas.", fx:{ mor:-6, rep:-2 } } ]},
    { label:"Négocier toute la nuit", hint:"Sûr", outcomes:[
      { weight:100, text:"Accord à 5 h 40 : un peu plus pour les premiers tours, un peu moins de sommeil pour vous.", fx:{ form:-10, rep:6, money:0.004 } } ]},
    { label:"Passer le micro", hint:"Discret", outcomes:[
      { weight:100, text:"Quelqu'un d'autre parle, et mieux que vous. Vous découvrez le plaisir d'applaudir.", fx:{ mor:4, form:2 } } ]}
  ]},
{ id:'su_fede', cat:"Fédération", icon:'🏛️', w:110, cond:{ flag:'fede_ennemi', delai:2, rMax:200 },
  text:"La fédération qui avait rayé votre nom de ses listes change de président. Le nouveau parle de vous comme de « notre fierté » et propose une affiche, une cérémonie et une photo.",
  options:[
    { label:"Accepter, avec le sourire", hint:"Rentable", outcomes:[
      { weight:100, text:"L'affiche est ratée, le chèque est bon. Trois anciens du comité vous assurent qu'ils y ont toujours cru.", fx:{ money:0.03, rep:4, mor:-4 } } ]},
    { label:"Exiger des invitations pour les jeunes", hint:"Classe", outcomes:[
      { weight:60, text:"La règle change : les invitations iront au classement, plus au nom de famille. La règle, elle, porte déjà le vôtre.", fx:{ rep:10, mor:10 } },
      { weight:40, text:"Le nouveau président trouve l'idée excellente, et ne rappelle jamais.", fx:{ mor:-3, rep:3 } } ]},
    { label:"Refuser", hint:"Franc", outcomes:[
      { weight:100, text:"« La photo, je l'ai déjà. C'est celle du tableau où mon nom n'était pas. » La phrase fait le tour du pays.", fx:{ rep:8, mor:4 } } ]}
  ]},

/* ── Les gens qu'on a laissés ── */
{ id:'su_ami', cat:"Vie perso", icon:'🍼', w:120, cond:{ flag:'friend_lost', delai:2 },
  text:"Votre ami d'enfance, celui du mariage, a eu une fille. Vous l'apprenez par la photo d'un cousin. Elle tient une raquette en mousse.",
  options:[
    { label:"Prendre l'avion", hint:"Humain", outcomes:[
      { weight:75, text:"Il ouvre la porte, vous regarde, et dit : « Tu as raté le mariage, tu peux bien rester dîner. »", fx:{ mor:20, form:-6, flag:'ami_retrouve' } },
      { weight:25, text:"La conversation est polie. C'est ce qu'il y a de pire. Vous repartez avant le dessert.", fx:{ mor:-8, form:-6 } } ]},
    { label:"Envoyer une vraie raquette", hint:"Discret", outcomes:[
      { weight:100, text:"Elle sera trop grande pendant dix ans. Il l'accroche au mur et vous envoie la photo, sans commentaire. Vous avez de nouveau son numéro.", fx:{ mor:9 } } ]}
  ]},
{ id:'su_amour', cat:"Vie perso", icon:'✈️', w:120, cond:{ flag:'gave_up_love', delai:3 },
  text:"Porte 34, vol retardé. La personne à qui vous aviez préféré le tennis attend le même avion. Il reste deux heures, et une chaise libre.",
  options:[
    { label:"S'asseoir", hint:"Courageux", outcomes:[
      { weight:45, text:"Le vol est annulé. Dans toute la salle, vous êtes les deux seules personnes à ne pas vous plaindre.", fx:{ mor:22, form:-4, flag:'amour_retrouve' } },
      { weight:55, text:"Vous parlez de tout, sauf du choix que vous aviez fait. Dans l'avion, vous n'êtes pas sur la même rangée.", fx:{ mor:-3, men:2 } } ]},
    { label:"Changer de porte", hint:"Prudent", outcomes:[
      { weight:100, text:"Vous regardez les avions depuis la porte 51. La semaine suivante, vous jouez très bien, et vous n'avez personne à qui le dire.", fx:{ form:8, mor:-8 } } ]}
  ]},
{ id:'su_patron', cat:"Sponsors", icon:'🏭', w:120, cond:{ flag:'patron', delai:2 },
  text:"L'homme qui vous soutient depuis vos cours du mercredi ferme son usine. Il vient vous annoncer lui-même qu'il ne pourra plus payer, et il s'en excuse.",
  options:[
    { label:"Jouer une exhibition pour ses salariés", hint:"Humain", outcomes:[
      { weight:100, text:"Un gymnase plein, un filet emprunté au collège. Vous perdez exprès contre la comptable. Personne n'est dupe, tout le monde est debout.", fx:{ mor:16, rep:6, form:-4 } } ]},
    { label:"Garder son logo, gratuitement", hint:"Classe", outcomes:[
      { weight:100, text:"Vous portez un an le logo d'une entreprise qui n'existe plus. On vous en parle plus que de tous les autres.", fx:{ mor:10, rep:4 } } ]},
    { label:"Le remercier, et tourner la page", hint:"Raisonnable", outcomes:[
      { weight:100, text:"C'est propre, et c'est normal. Un mercredi, vous refaites quand même le trajet du club, sans raison.", fx:{ mor:-4 } } ]}
  ]},

/* ── Bêtes et manies ── */
{ id:'su_chien', cat:"Vie perso", icon:'🐕', w:100, cond:{ flag:'dog', delai:3 },
  text:"Votre chien, mascotte du vestiaire, boite depuis l'aube. Le vétérinaire peut le recevoir à 14 heures. Vous jouez à 14 h 30.",
  options:[
    { label:"Y aller, et courir", hint:"Risqué", outcomes:[
      { weight:60, text:"Une épine. Une épine de quatre millimètres. Vous entrez sur le court à 14 h 29, en chaussures de ville.", fx:{ mor:12, form:-6 } },
      { weight:40, text:"C'est plus sérieux que prévu. Il s'en remet en trois semaines. Vous, en quatre.", fx:{ mor:-6, money:-0.003 } } ]},
    { label:"Envoyer votre kiné", hint:"Rationnel", outcomes:[
      { weight:100, text:"Il soigne la patte, refuse d'être payé et demande que ça ne s'ébruite pas. Le vestiaire est au courant avant la fin du premier set.", fx:{ mor:8, rep:2 } } ]}
  ]},
{ id:'su_chat', cat:"Insolite", icon:'🐈', w:100, cond:{ flag:'cat', delai:2 },
  text:"L'hôtel au karaoké vous écrit. Break, le chat, était une chatte : quatre petits. Ils s'appellent Ace, Let, Smash et Daniel.",
  options:[
    { label:"En adopter un", hint:"Humain", outcomes:[
      { weight:100, text:"Vous prenez Daniel. Il dort sur vos raquettes et ne supporte pas les gauchers.", fx:{ mor:12 } } ]},
    { label:"Envoyer des croquettes et une photo dédicacée", hint:"Classe", outcomes:[
      { weight:100, text:"La photo est accrochée à la réception, entre le règlement intérieur et la liste des chansons. Break a sa gamelle juste en dessous.", fx:{ mor:7, rep:1 } } ]}
  ]},
{ id:'su_bouteilles', cat:"Rituels", icon:'🍶', w:100, cond:{ flag:'bottles', delai:1 },
  text:"Un ramasseur de balles trébuche et renverse vos deux bouteilles. À 5-5 dans le dernier set. Tout le stade retient son souffle, et lui aussi.",
  options:[
    { label:"Le rassurer, et jouer sans", hint:"Classe", outcomes:[
      { weight:60, text:"Vous lui tapez dans la main et vous gagnez les deux jeux suivants. Les bouteilles n'y étaient pour rien. Vous le saviez. Vous respirez mieux quand même.", fx:{ men:3, rep:5, mor:8 } },
      { weight:40, text:"Vous lui souriez, puis vous perdez les deux jeux suivants en regardant votre chaise.", fx:{ men:-1, rep:4 } } ]},
    { label:"Tout réaligner", hint:"Risqué", outcomes:[
      { weight:100, text:"Une minute dix. L'arbitre vous avertit, le public chante, le gamin pleure de rire. Vous aussi, un peu plus tard.", fx:{ rep:4, disc:-4, mor:4 } } ]}
  ]},
{ id:'su_mur', cat:"Étapes", icon:'🖐️', w:100, cond:{ flag:'mur', delai:4, rMax:150 },
  text:"Le couloir du court central, encore. Devant vous, quelqu'un joue ici pour la première fois, et ça se voit. L'employé dit « Bonne chance ». Il vous reste trois secondes avant la lumière.",
  options:[
    { label:"Montrer le mur", hint:"Humain", outcomes:[
      { weight:100, text:"Une main sur le mur, puis l'autre. Personne n'a rien dit. Ce geste-là continuera sans vous.", fx:{ mor:14, men:1 } } ]},
    { label:"Rester dans votre match", hint:"Pro", outcomes:[
      { weight:100, text:"Vous jouez bien. Dans le couloir du retour, il y a une trace de main, un peu plus basse que la vôtre.", fx:{ form:4, mor:3 } } ]}
  ]},
{ id:'su_padel', cat:"Vestiaire", icon:'🏗️', w:100, cond:{ flag:'padel', delai:2 },
  text:"Votre associé veut ouvrir un quatrième club de padel. Dans votre ville. À la place des deux derniers courts de tennis du quartier.",
  options:[
    { label:"Signer", hint:"Rentable", outcomes:[
      { weight:100, text:"Le club est plein dès le premier mois. Votre premier professeur passe devant sans entrer.", fx:{ money:0.12, mor:-10 } } ]},
    { label:"Bloquer le projet", hint:"Risqué", outcomes:[
      { weight:65, text:"Les deux courts restent. Votre associé aussi, finalement : il s'est remis au tennis.", fx:{ mor:10, rep:4 } },
      { weight:35, text:"Il rachète vos parts et construit quand même, trois rues plus loin.", fx:{ money:0.06, mor:2 } } ]},
    { label:"Proposer les deux, côte à côte", hint:"Long terme", outcomes:[
      { weight:100, text:"Deux courts de tennis, deux pistes de padel, un seul bar. Au bar, tout le monde a raison.", fx:{ money:0.04, mor:8, rep:2 } } ]}
  ]},

/* ── La tête ── */
{ id:'su_aveu', cat:"Mental", icon:'💌', w:110, cond:{ flag:'known_choker', delai:1 },
  text:"Depuis que vous avez avoué trembler sur les balles de match, des inconnus vous écrivent. Des pilotes, des chirurgiens, une dame qui passe son permis pour la sixième fois.",
  options:[
    { label:"Leur répondre", hint:"Humain", outcomes:[
      { weight:100, text:"Vous répondez à tous, la nuit, dans les hôtels. La dame a eu son permis. Vous tremblez toujours, mais en bonne compagnie.", fx:{ men:4, mor:10, form:-3 } } ]},
    { label:"En faire une conférence", hint:"Médiatique", outcomes:[
      { weight:60, text:"On vous paie pour raconter votre peur. Elle rapporte enfin quelque chose.", fx:{ money:0.02, rep:5 } },
      { weight:40, text:"À la moitié, vous perdez vos notes. Silence. Puis quelqu'un applaudit : c'était la meilleure démonstration possible.", fx:{ rep:7, men:1 } } ]}
  ]},
{ id:'su_etincelle', cat:"Mental", icon:'✨', w:130, cond:{ flag:'lost_spark', delai:1 },
  text:"Un court municipal, un dimanche. Vous étiez là pour accompagner un ami. Quelqu'un vous tend une raquette de location, au cordage détendu.",
  options:[
    { label:"Jouer pour rien", hint:"Humain", outcomes:[
      { weight:65, text:"Deux heures sans compter les points. Dans la voiture, vous remarquez que vous sifflez.", fx:{ mor:24, m:2 } },
      { weight:35, text:"Vous frappez dix minutes et vous rendez la raquette. Dix minutes, c'est déjà plus qu'hier.", fx:{ mor:8 } } ]},
    { label:"Dire non, et regarder", hint:"Prudent", outcomes:[
      { weight:100, text:"Vous regardez deux retraités se disputer une ligne pendant une heure. Vous aviez oublié que ce jeu était drôle.", fx:{ mor:12 } } ]}
  ]},

/* ══ LA DERNIÈRE SAISON ══ */
{ id:'ad_banderole', cat:"Retraite", icon:'🎏', w:260, cond:{ derniere:true },
  text:"Le tournoi de vos débuts vous attend avec une banderole. Votre nom y est mal orthographié, comme la première fois.",
  options:[
    { label:"Garder la banderole", hint:"Humain", outcomes:[
      { weight:100, text:"Elle mesure onze mètres. Elle ne tient dans aucun des appartements que vous avez connus.", fx:{ mor:10, rep:3 } } ]},
    { label:"Demander le court 7", hint:"Honnête", outcomes:[
      { weight:100, text:"Celui du premier jour. Il y a toujours la même bosse près de la ligne. Vous êtes la seule personne au monde que ça émeut.", fx:{ mor:12 } } ]}
  ]},
{ id:'ad_casier', cat:"Retraite", icon:'🔐', w:240, cond:{ derniere:true },
  text:"Dans le vestiaire, votre casier habituel porte une petite plaque à votre nom. Personne ne veut dire qui l'a vissée. Un junior attend, son sac à la main, de savoir où se mettre.",
  options:[
    { label:"Lui laisser le casier", hint:"Classe", outcomes:[
      { weight:100, text:"« Il ferme mal, il faut taper en bas à gauche. » C'est votre dernier conseil technique, et le plus sûr.", fx:{ mor:12, rep:4 } } ]},
    { label:"Le garder jusqu'au bout", hint:"Franc", outcomes:[
      { weight:100, text:"Il vous reste quelques semaines à taper en bas à gauche. Vous comptez bien en profiter.", fx:{ mor:6, form:4 } } ]}
  ]},
{ id:'ad_rival', cat:"Rivalité", icon:'⚔️', w:260, cond:{ derniere:true },
  text:"{rival} demande à vous parler. Vous vous attendez à un hommage. C'est une question : « Qui est-ce que je vais avoir envie de battre, maintenant ? »",
  options:[
    { label:"« Toi. Tu verras, c'est dur. »", hint:"Franc", outcomes:[
      { weight:100, text:"{rival} met un moment à répondre. Vous n'aviez jamais gagné un échange aussi vite.", fx:{ mor:12, clutchRival:3 } } ]},
    { label:"Proposer de frapper, sans arbitre", hint:"Humain", outcomes:[
      { weight:100, text:"Une heure et demie sans compter. Vous êtes d'accord sur toutes les lignes, ce qui n'était jamais arrivé.", fx:{ mor:15, form:-3 } } ]}
  ]},
{ id:'ad_sac', cat:"Voyages", icon:'🧳', w:220, cond:{ derniere:true },
  text:"Vous videz votre sac de voyage jusqu'au fond, pour la première fois depuis des années. Onze savons d'hôtel, trois passeports périmés, un grip de votre première saison.",
  options:[
    { label:"Tout garder", hint:"Honnête", outcomes:[
      { weight:100, text:"Vous remettez tout dans le sac, sauf les savons. Vous en gardez un.", fx:{ mor:8 } } ]},
    { label:"Donner le sac", hint:"Classe", outcomes:[
      { weight:100, text:"Une gamine du club l'a sur l'épaule dès le lendemain. Le sac est plus grand qu'elle.", fx:{ mor:11, rep:2 } } ]}
  ]},
{ id:'ad_doute', cat:"Retraite", icon:'🚪', w:220, cond:{ derniere:true },
  text:"Vous n'aviez pas aussi bien joué depuis longtemps. Votre entraîneur ne dit rien, mais il a déjà regardé le calendrier de l'an prochain. Vous l'avez vu faire.",
  options:[
    { label:"Tenir parole", hint:"Classe", outcomes:[
      { weight:100, text:"« Non. » Un mot, et la saison redevient ce qu'elle était : la dernière, et peut-être la plus belle.", fx:{ form:10, mor:10 } } ]},
    { label:"Jeter un œil au calendrier", hint:"Risqué", outcomes:[
      { weight:100, text:"Juste pour voir. Au téléphone, votre mère soupire avant même la fin de votre phrase.", fx:{ mor:5, form:4 } } ]}
  ]}
];
EVENTS.push(...SUITES);

/* ─────────────── Le carnet : quand une anecdote est crédible ───────────────
   Mêmes conditions que les événements. Sans entrée ici, l'anecdote peut tomber
   à n'importe quel moment. */
const CARNET_COND = {
  m5:{ rMax:400 }, m7:{ rMax:500 }, m8:{ aMin:20 }, m10:{ rMax:250 }, m11:{ rMax:40 }, m14:{ rMax:350 },
  m16:{ rMax:90 }, m17:{ aMin:18 }, m19:{ rMax:50 }, m21:{ aMin:18 }, m22:{ aMin:26 }, m23:{ rMax:150 }, m24:{ rMax:120 },
  mx3:{ aMin:18 }, mx7:{ rMax:200 }, mx13:{ rMax:600 }, mx19:{ rMin:200 }, mx20:{ rMax:400 },
  my2:{ rMin:120 }, my7:{ rMax:300 }, my9:{ rMax:200 }, my10:{ rMax:250 }, my13:{ rMax:150 }, my14:{ rMax:400 },
  my15:{ aMin:26 }, my16:{ rMax:300 }, my18:{ rMax:120 }, my19:{ aMin:22 }, my20:{ rMax:120, aMin:24 },
  a_arbitre:{ rMin:200 }, a_trophee:{ rMin:200 }, a_public:{ rMin:200 }, a_wifi:{ rMin:120 }, a_hotel:{ rMin:120 }, a_raquettes:{ aMin:18 }
};

/* ─────────────── Le livre du circuit ───────────────
   Les records du monde de la partie. sens:-1 = le plus petit gagne. */
const LIVRE_RECORDS = [
  { k:'slam',   icon:'💎', nom:"Titres du Grand Chelem" },
  { k:'no1',    icon:'👑', nom:"Semaines à la place de n°1" },
  { k:'titres', icon:'🏆', nom:"Titres sur le grand circuit" },
  { k:'meme',   icon:'🔁', nom:"Titres dans le même Grand Chelem" },
  { k:'saison', icon:'🔥', nom:"Titres en une saison" },
  { k:'gagnes', icon:'📈', nom:"Victoires en une saison" },
  { k:'age',    icon:'🕰️', nom:"Vainqueur de Grand Chelem le plus âgé", ans:true },
  { k:'jeune',  icon:'🍼', nom:"Plus jeune n°1 mondial", ans:true, sens:-1 }
];

/* ─────────────── Les fins de carrière ───────────────
   On lit la liste de haut en bas : la première condition remplie donne son nom à la
   carrière. `f` rassemble les faits (voir Career.faits). `nomF` : le nom au féminin. */
const FINS = [
  { id:'livre',     icon:'📖', nom:"Le livre à votre nom",
    txt:"Dans le livre du circuit, plusieurs lignes portent désormais votre nom. Il faudra des années avant qu'on y touche, et quelqu'un essaie déjà.",
    si:f => f.records >= 4 && f.slam >= 5 },
  { id:'terre',     icon:'🟠', nom:"Le roi de la terre battue", nomF:"La reine de la terre battue",
    txt:"Pendant des années, le printemps vous a appartenu. On repeindra les lignes, on arrosera l'ocre, et on parlera encore de vos glissades.",
    si:f => f.slamSurf.clay >= 3 && f.slamSurf.clay >= f.slam * 0.5 },
  { id:'gazon',     icon:'🟢', nom:"Le seigneur du gazon", nomF:"La souveraine du gazon",
    txt:"Trois semaines par an, l'herbe obéissait. Personne n'a jamais bien compris comment, et vous n'avez jamais rien expliqué.",
    si:f => f.slamSurf.grass >= 2 && f.slamSurf.grass >= f.slam * 0.4 },
  { id:'regne',     icon:'♛', nom:"Le long règne",
    txt:"Des semaines, des mois, des années tout en haut. Certains sont arrivés sur le circuit et l'ont quitté sans avoir connu d'autre numéro un.",
    si:f => f.no1 >= 150 },
  { id:'quatre',    icon:'🌍', nom:"Les quatre coins du monde",
    txt:"Melbourne, Paris, Londres, New York. Quatre villes, quatre surfaces ou presque, quatre fois votre nom sur le socle.",
    si:f => f.carriereSlam },
  { id:'dur',       icon:'🔵', nom:"Le maître du dur", nomF:"La patronne du dur",
    txt:"Le dur ne pardonne rien aux genoux et rien aux hésitants. Il a gardé vos genoux et vous a tout donné en échange.",
    si:f => f.slamSurf.hard >= 3 },
  { id:'coupes',    icon:'🏆', nom:"Un nom sur les coupes",
    txt:"Votre nom est gravé plusieurs fois sur les plus belles coupes du monde. Le graveur connaît l'orthographe, maintenant.",
    si:f => f.slam >= 2 },
  { id:'quinzaine', icon:'🌠', nom:"Une quinzaine pour toujours",
    txt:"Un seul Grand Chelem. Sept matchs en deux semaines, et tout le reste de votre vie pour les raconter.",
    si:f => f.slam === 1 },
  { id:'sommet',    icon:'🥇', nom:"La vue d'en haut",
    txt:"Numéro un mondial. On vous dira qu'il manque un Grand Chelem. Vous répondrez que la vue était belle.",
    si:f => f.best === 1 },
  { id:'hymne',     icon:'🎽', nom:"L'hymne et le drapeau",
    txt:"L'or olympique autour du cou. Le reste de la planète a oublié votre classement ce jour-là, et vous aussi.",
    si:f => f.or >= 1 },
  { id:'couronne',  icon:'🤴', nom:"Le roi sans couronne", nomF:"La reine sans couronne",
    txt:"Tout le monde vous voyait soulever un Grand Chelem. Il a seulement manqué que ça arrive.",
    si:f => f.best <= 5 || f.finales >= 1 },
  { id:'nation',    icon:'🏟️', nom:"Pour l'équipe",
    txt:"Vos plus belles victoires ne vous ont pas rapporté un point. Vous ne les échangeriez contre rien.",
    si:f => f.davis >= 1 },
  { id:'duel',      icon:'⚔️', nom:"L'autre nom du duel",
    txt:"On ne citera jamais votre nom sans celui de {rival}. Ça vous a longtemps agacé. Aujourd'hui, ça vous va.",
    si:f => f.duels >= 15 && f.best <= 200 },
  { id:'caisse',    icon:'🪙', nom:"La caisse vide",
    txt:"Ce n'est ni le corps ni l'envie : c'est le compte en banque. Le tennis coûte cher à ceux qui ne gagnent pas assez.",
    si:f => f.ruine },
  { id:'corps',     icon:'🩹', nom:"Le corps a dit non",
    txt:"Des saisons entières à l'infirmerie, mises bout à bout. Personne ne saura jamais jusqu'où vous seriez monté. Vous non plus.",
    si:f => f.blesse >= 70 && f.blesse >= f.saisons * 46 * 0.17 },
  { id:'automne',   icon:'🍂', nom:"La fleur d'automne",
    txt:"Vos meilleures saisons sont venues quand les autres pliaient bagage. On vous disait en retard. Vous étiez à l'heure, à la vôtre.",
    si:f => f.ageBest >= 30 && f.best <= 150 },
  { id:'central',   icon:'🎾', nom:"Un visage du central",
    txt:"Pas de coupe géante, mais vingt mille personnes savaient prononcer votre nom. C'est rare, et ça ne se rejoue pas.",
    si:f => f.best <= 30 },
  { id:'cent',      icon:'💯', nom:"Dans les cent premiers",
    txt:"Des millions de gens jouent au tennis. Pendant un moment, il n'y en a pas eu cent de meilleurs que vous.",
    si:f => f.best <= 100 },
  { id:'avant',     icon:'🌅', nom:"Parti avant l'heure", nomF:"Partie avant l'heure",
    txt:"Vous avez rangé la raquette avant vos plus belles années. Il restera toujours une question, et vous l'avez choisie.",
    si:f => f.age <= 25 && f.best <= 400 },
  { id:'lumiere',   icon:'🕯️', nom:"Le dernier à éteindre", nomF:"La dernière à éteindre",
    txt:"À l'âge où les autres commentent les matchs, vous jouiez encore les vôtres. Le gardien vous laissait les clés.",
    si:f => f.age >= 38 },
  { id:'aeroports', icon:'🛫', nom:"Cent aéroports, aucun regret",
    txt:"Vous avez vu le monde par ses clubs-houses. Vous connaissez les cordeurs, les gardiens, les chats. C'est une vie, et c'était la vôtre.",
    si:f => f.best <= 300 && f.saisons >= 10 },
  { id:'jourjour',  icon:'🧱', nom:"L'ouvrier du circuit", nomF:"L'ouvrière du circuit",
    txt:"Des années de courts sans tribunes et de matchs sans arbitre. Le tennis tient debout grâce à des gens comme vous, et il oublie de le dire.",
    si:f => f.saisons >= 8 },
  { id:'passage',   icon:'🚏', nom:"Un passage sur le circuit",
    txt:"Ça n'a pas duré, et ça a compté. Vous saurez toujours ce que ça fait d'entrer sur un court quand c'est votre métier.",
    si:() => true }
];

/* ─────────────── Ce que vos choix sont devenus ───────────────
   Trois lignes au plus sur l'écran de fin, dans cet ordre de préférence. */
const EPILOGUES = [
  { flag:'dette_payee',    t:"La maison de famille est de nouveau la vôtre. Le mur du garage n'a pas été repeint." },
  { flag:'bourses',        t:"L'académie ouvre toujours à huit heures. Le mur du fond, lui, n'a pas d'horaires." },
  { flag:'amour_retrouve', t:"Vous n'avez jamais su quelle compagnie avait annulé ce vol. Vous lui enverriez bien des fleurs." },
  { flag:'rival_paix',     t:"{rival} vous a téléphoné le soir même. Vous avez parlé d'autre chose que de tennis." },
  { flag:'rival_respect',  t:"{rival} garde une place pour vous dans son box. On vous y entend rire pendant les balles de break." },
  { flag:'rival_haine', sauf:'rival_paix', t:"{rival} n'a rien dit sur votre départ. On lui a pourtant posé la question onze fois." },
  { flag:'ami_retrouve',   t:"La fille de votre ami joue maintenant avec une raquette à sa taille. Elle tient son revers de vous, et son caractère aussi." },
  { flag:'pere_paix',      t:"Votre père commente encore vos matchs, à table. Il refait surtout ceux que vous avez gagnés." },
  { flag:'prof_venu',      t:"Votre professeur garde son billet de tribune entre deux copies." },
  { flag:'mecene',         t:"Il y a trois courts dans des quartiers qui n'en avaient pas. Tous ont leur filet." },
  { flag:'club_sauve',     t:"Le club de votre enfance a ses deux courts refaits. On y entre toujours sans carte." },
  { flag:'coach_loyal',    t:"Votre entraîneur a pris un autre élève. Une fois sur trois, il l'appelle par votre prénom." },
  { flag:'micro',          t:"La chaîne vous attend en cabine. Vous aurez toujours un avis sur la seconde balle des autres." },
  { flag:'dog',            t:"Le chien ne comprend pas pourquoi vous ne faites plus de valise. Il surveille la porte." },
  { flag:'cat',            t:"Quelque part au-dessus d'un karaoké, un chat dort sous une photo de vous." },
  { flag:['syndicat','atp_council'], t:"Les joueurs classés au-delà de la 150e place gagnent un peu mieux leur vie. Peu savent pourquoi." },
  { flag:'academy', sauf:'bourses', t:"Une académie porte votre nom. Vous y passez trois fois par an, et toujours par la grande porte." },
  { flag:'dette_famille', sauf:'dette_payee', t:"Ce que vous devez à vos parents n'a jamais été écrit nulle part. Vous le remboursez un dimanche sur deux." },
  { flag:'friend_lost', sauf:'ami_retrouve', t:"Votre ami d'enfance a regardé votre dernier match. Il ne vous l'a dit qu'un an plus tard." },
  { flag:'gave_up_love', sauf:'amour_retrouve', t:"Dans les aéroports, devant la porte 34, il vous arrive encore de ralentir." },
  { flag:'nemesis_kid',    t:"Le junior que vous aviez pris de haut signe ses autographes en regardant les gens dans les yeux." },
  { flag:'arnaque',        t:"Vous lisez désormais les contrats jusqu'à la dernière ligne, y compris celui du pressing." },
  { flag:'padel',          t:"Vos clubs de padel tournent tout seuls. Vous n'avez toujours pas compris la règle de la vitre." },
  { flag:'bottles',        t:"Sur votre table de cuisine, deux bouteilles parfaitement alignées. On ne vous pose plus la question." },
  { flag:'diplome',        t:"Votre diplôme sert enfin. Vous relisez les contrats des plus jeunes, gratuitement." }
];
