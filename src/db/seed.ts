import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  delegateProfiles,
  newsArticles,
  officialQuestions,
  officialResponses,
  pollOptions,
  polls,
  requestCategories,
  requestMessages,
  requestStatusHistory,
  requests,
} from './schema.ts';
import { hashTrackingSecret } from '../lib/security.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const [{ value: categoryCount }] = await db
    .select({ value: count() })
    .from(requestCategories);

  if (Number(categoryCount) > 0) {
    return;
  }

  // 1. Catégories de demandes
  const categories = await db
    .insert(requestCategories)
    .values([
      {
        slug: 'pedagogie',
        labelFr: 'Pédagogie & Évaluations',
        labelEn: 'Pedagogy & Evaluations',
        description: 'Corrections, sujets de projets, rythme du tronc commun et examens.',
        sortOrder: 1,
      },
      {
        slug: 'infrastructure',
        labelFr: 'Campus & Clusters',
        labelEn: 'Campus & Clusters',
        description: 'Postes iMac/Linux, réseau, climatisation, ergonomie et espaces de travail.',
        sortOrder: 2,
      },
      {
        slug: 'administration',
        labelFr: 'Administration & Bocal',
        labelEn: 'Administration & Bocal',
        description: 'Conventions de stage, justificatifs, règlement intérieur et bourses.',
        sortOrder: 3,
      },
      {
        slug: 'vie-etudiante',
        labelFr: 'Vie étudiante & Associations',
        labelEn: 'Student Life & Clubs',
        description: 'Événements, locaux associatifs, restauration et initiatives étudiantes.',
        sortOrder: 4,
      },
      {
        slug: 'bien-etre',
        labelFr: 'Bien-être & Santé mentale',
        labelEn: 'Wellbeing & Mental Health',
        description: 'Soutien psychologique, prévention du burnout et ambiance des clusters.',
        sortOrder: 5,
      },
      {
        slug: 'accessibilite',
        labelFr: 'Accessibilité & Inclusion',
        labelEn: 'Accessibility & Inclusion',
        description: 'Aménagements de postes, accessibilité PMR et signalements confidentiels.',
        sortOrder: 6,
      },
    ])
    .returning();

  const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c.id]));

  // 2. Délégués étudiants (profils de démonstration)
  const delegates = await db
    .insert(delegateProfiles)
    .values([
      {
        fullName: 'Claire Moreau',
        campusLogin: 'cmoreau',
        cohort: 'Promo 2024',
        roleTitle: 'Déléguée — Pédagogie & Tronc commun',
        specialty: 'Évaluations, Blackhole & Projets',
        bio: 'Étudiante en spécialisation systèmes, je centralise vos retours sur les sujets du tronc commun, la disponibilité des créneaux d’examen et les échanges pédagogiques avec le Bocal.',
        photoUrl: '/src/assets/images/delegate_claire_1797541599978.jpg',
        officeHours: 'Mardi · 14h00–17h00 (Agora E2)',
        displayOrder: 1,
      },
      {
        fullName: 'Karim Benali',
        campusLogin: 'kbenali',
        cohort: 'Promo 2024',
        roleTitle: 'Délégué — Infrastructure & Clusters',
        specialty: 'Matériel, Réseau & Sécurité campus',
        bio: 'Passionné par l’architecture réseau et le hardware, je fais le lien avec l’équipe technique du campus pour les pannes de postes, l’ergonomie et les accès nocturnes.',
        photoUrl: '/src/assets/images/delegate_karim_1797541599934.jpg',
        officeHours: 'Mercredi · 15h00–18h00 (Cluster 1)',
        displayOrder: 2,
      },
      {
        fullName: 'Maya Patel',
        campusLogin: 'mpatel',
        cohort: 'Promo 2025',
        roleTitle: 'Déléguée — Bien-être & Inclusion',
        specialty: 'Écoute confidentielle & Accessibilité',
        bio: 'À l’écoute des situations individuelles ou sensibles. Vous pouvez me contacter directement pour un échange confidentiel ou un accompagnement vers les dispositifs d’aide.',
        photoUrl: '/src/assets/images/delegate_maya_1797541600525.jpg',
        officeHours: 'Jeudi · 13h30–16h30 (Salle Calme)',
        displayOrder: 3,
      },
      {
        fullName: 'Lucas Vernier',
        campusLogin: 'lvernier',
        cohort: 'Promo 2025',
        roleTitle: 'Délégué — Administration & Stages',
        specialty: 'Conventions, Alternance & Bocal',
        bio: 'Je suis les dossiers administratifs collectifs, les délais de signature de conventions et la publication des comptes rendus hebdomadaires des réunions Bocal.',
        photoUrl: '/src/assets/images/delegate_lucas_1797541600419.jpg',
        officeHours: 'Vendredi · 14h00–17h00 (Cafétéria)',
        displayOrder: 4,
      },
    ])
    .returning();

  // 3. Demandes publiques approuvées (données de démonstration) + 1 demande en attente de modération
  const demoRequests = await db
    .insert(requests)
    .values([
      {
        trackingCode: 'AGORA-DEMO01',
        trackingSecretHash: hashTrackingSecret('demo-secret-01'),
        authorUserId: null,
        isAnonymous: true,
        visibility: 'public',
        title: 'Ouverture d’un créneau d’examen supplémentaire le vendredi matin',
        description:
          '[Exemple de démonstration] Plusieurs étudiants en fin de tronc commun rencontrent des difficultés à obtenir une place aux sessions d’examen du jeudi soir. Serait-il possible d’ajouter un créneau le vendredi matin ?',
        publicTitle: 'Ajout d’un créneau d’examen supplémentaire le vendredi matin',
        publicDescription:
          'De nombreux étudiants en fin de tronc commun constatent une saturation des créneaux d’examen le jeudi soir et demandent l’ouverture d’une session complémentaire le vendredi matin.',
        categoryId: catBySlug['pedagogie'],
        priority: 'high',
        status: 'resolue',
        isPublicApproved: true,
        assignedDelegateId: delegates[0].id,
        upvoteCount: 42,
        dataConsentAccepted: true,
      },
      {
        trackingCode: 'AGORA-DEMO02',
        trackingSecretHash: hashTrackingSecret('demo-secret-02'),
        authorUserId: null,
        isAnonymous: false,
        visibility: 'public',
        title: 'Calibration de la ventilation et chauffage en zone cluster E3',
        description:
          '[Exemple de démonstration] Depuis deux semaines, la température dépasse 25°C dans la rangée nord du cluster E3 en fin d’après-midi.',
        publicTitle: 'Régulation thermique et ventilation dans la rangée nord du cluster E3',
        publicDescription:
          'Plusieurs étudiants signalent une chaleur excessive et un manque de renouvellement d’air dans la rangée nord du cluster E3 entre 15h et 21h.',
        categoryId: catBySlug['infrastructure'],
        priority: 'medium',
        status: 'transmise_bocal',
        isPublicApproved: true,
        assignedDelegateId: delegates[1].id,
        upvoteCount: 29,
        dataConsentAccepted: true,
      },
      {
        trackingCode: 'AGORA-DEMO03',
        trackingSecretHash: hashTrackingSecret('demo-secret-03'),
        authorUserId: null,
        isAnonymous: true,
        visibility: 'public',
        title: 'Délais de signature des conventions de stage en période estivale',
        description:
          '[Exemple de démonstration] Certains étudiants attendent plus de 10 jours ouvrés pour le retour d’une convention signée.',
        publicTitle: 'Réduction et transparence des délais de signature des conventions de stage',
        publicDescription:
          'Demande collective visant à afficher un délai estimatif de traitement des conventions de stage et à prioriser les départs imminents.',
        categoryId: catBySlug['administration'],
        priority: 'high',
        status: 'attente_reponse',
        isPublicApproved: true,
        assignedDelegateId: delegates[3].id,
        upvoteCount: 37,
        dataConsentAccepted: true,
      },
      {
        trackingCode: 'AGORA-DEMO04',
        trackingSecretHash: hashTrackingSecret('demo-secret-04'),
        authorUserId: null,
        isAnonymous: false,
        visibility: 'public',
        title: 'Mise à disposition de claviers ergonomiques et repose-poignets à l’accueil',
        description:
          '[Exemple de démonstration] Possibilité d’emprunter sur carte étudiante des repose-poignets ou souris verticales pour prévenir les TMS.',
        publicTitle: 'Prêt de matériel ergonomique (repose-poignets et souris verticales)',
        publicDescription:
          'Proposition d’achat d’un petit stock de matériel ergonomique empruntable à la journée contre dépôt de badge pour limiter les douleurs posturales.',
        categoryId: catBySlug['accessibilite'],
        priority: 'medium',
        status: 'en_analyse',
        isPublicApproved: true,
        assignedDelegateId: delegates[2].id,
        upvoteCount: 19,
        dataConsentAccepted: true,
      },
      {
        trackingCode: 'AGORA-DEMO05',
        trackingSecretHash: hashTrackingSecret('demo-secret-05'),
        authorUserId: null,
        isAnonymous: true,
        visibility: 'public',
        title: 'Clarification sur les critères de pause médicale du Blackhole',
        description:
          '[Exemple de démonstration] Demande soumise en attente de relecture et d’anonymisation avant publication.',
        publicTitle: null,
        publicDescription: null,
        categoryId: catBySlug['bien-etre'],
        priority: 'urgent',
        status: 'nouvelle',
        isPublicApproved: false,
        moderationNotes: 'À relire et anonymiser par un délégué avant toute publication publique.',
        assignedDelegateId: delegates[2].id,
        upvoteCount: 0,
        dataConsentAccepted: true,
      },
    ])
    .returning();

  // Historiques de statut
  await db.insert(requestStatusHistory).values([
    {
      requestId: demoRequests[0].id,
      fromStatus: null,
      toStatus: 'nouvelle',
      note: 'Demande soumise de manière anonyme via 42 Agora.',
      changedByLabel: 'Système 42 Agora',
    },
    {
      requestId: demoRequests[0].id,
      fromStatus: 'nouvelle',
      toStatus: 'transmise_bocal',
      note: 'Dossier consolidé et transmis lors du point hebdomadaire avec l’équipe pédagogique.',
      changedByLabel: 'Claire Moreau (Déléguée)',
    },
    {
      requestId: demoRequests[0].id,
      fromStatus: 'transmise_bocal',
      toStatus: 'resolue',
      note: 'Créneau du vendredi 9h30 ouvert sur l’intra pour une phase pilote de 6 semaines.',
      changedByLabel: 'Claire Moreau (Déléguée)',
    },
    {
      requestId: demoRequests[1].id,
      fromStatus: 'nouvelle',
      toStatus: 'transmise_bocal',
      note: 'Relevé des températures effectué sur 3 jours et transmis à la maintenance campus.',
      changedByLabel: 'Karim Benali (Délégué)',
    },
    {
      requestId: demoRequests[2].id,
      fromStatus: 'nouvelle',
      toStatus: 'attente_reponse',
      note: 'Question inscrite à l’ordre du jour du prochain comité administratif.',
      changedByLabel: 'Lucas Vernier (Délégué)',
    },
  ]);

  // Commentaires délégués
  await db.insert(requestMessages).values([
    {
      requestId: demoRequests[0].id,
      senderRole: 'delegate',
      senderDisplayName: 'Claire Moreau — Déléguée Pédagogie',
      message:
        'Le Bocal a confirmé l’ouverture d’une session pilote de 40 places chaque vendredi à 9h30 dès la semaine prochaine.',
      isInternal: false,
    },
    {
      requestId: demoRequests[1].id,
      senderRole: 'delegate',
      senderDisplayName: 'Karim Benali — Délégué Infrastructure',
      message:
        'L’équipe technique a vérifié les bouches de soufflage du secteur nord et programmé une intervention sur le variateur.',
      isInternal: false,
    },
  ]);

  // 4. Questions officielles au Bocal & Réponses autorisées
  const questions = await db
    .insert(officialQuestions)
    .values([
      {
        requestId: demoRequests[0].id,
        title: 'Ouverture d’un créneau d’examen hebdomadaire le vendredi matin',
        categorySlug: 'pedagogie',
        studentQuestion:
          'De nombreux étudiants du tronc commun ne parviennent pas à s’inscrire aux sessions d’examen du mardi et jeudi soir en raison d’un nombre de places insuffisant avant les échéances Blackhole.',
        delegateTransmissionNote:
          'Synthèse transmise le 04/12 avec les données de remplissage des 4 dernières sessions constatées par les étudiants.',
        transmittedByName: 'Claire Moreau',
        status: 'repondue',
        isPublished: true,
      },
      {
        requestId: demoRequests[2].id,
        title: 'Suivi et délais de validation des conventions de stage',
        categorySlug: 'administration',
        studentQuestion:
          'Comment les étudiants peuvent-ils connaître l’avancement exact de leur convention de stage et prioriser les signatures urgentes avant le début du contrat ?',
        delegateTransmissionNote:
          'Question portée par l’ensemble de l’équipe des délégués suite à 14 retours étudiants concordants.',
        transmittedByName: 'Lucas Vernier',
        status: 'repondue',
        isPublished: true,
      },
      {
        requestId: demoRequests[1].id,
        title: 'Régulation thermique du cluster E3 et maintenance des postes',
        categorySlug: 'infrastructure',
        studentQuestion:
          'Quelles mesures sont prévues pour améliorer la ventilation en rangée nord du cluster E3 et accélérer le remplacement des écrans défectueux ?',
        delegateTransmissionNote:
          'Dossier transmis le 12/12 avec la liste des 11 numéros de postes concernés.',
        transmittedByName: 'Karim Benali',
        status: 'en_cours',
        isPublished: true,
      },
    ])
    .returning();

  await db.insert(officialResponses).values([
    {
      questionId: questions[0].id,
      bocalResponseText:
        '[Exemple de réponse autorisée] Après analyse de la fréquentation sur les 2 derniers mois, l’équipe pédagogique ouvre un créneau d’examen supplémentaire de 40 places le vendredi matin à 9h30 pour une période test de 6 semaines.',
      responderRole: 'Le Bocal — Pôle Pédagogique (Exemple de démonstration)',
      actionTaken:
        'Mise en ligne du créneau récurrent du vendredi matin et bilan d’occupation prévu à J+45.',
      delegateCommentary:
        'Nous suivrons le taux de remplissage avec vous pendant les 6 semaines de test afin de demander sa pérennisation.',
      documentLabel: 'Note récapitulative — Créneaux examens (Démo)',
      documentUrl: null,
      isAuthorizedForPublication: true,
      authorizedAt: new Date(),
    },
    {
      questionId: questions[1].id,
      bocalResponseText:
        '[Exemple de réponse autorisée] Le délai standard est de 5 jours ouvrés hors période de rentrée. Un guichet dédié aux départs sous 72h est désormais accessible via le formulaire administratif avec mention « Départ imminent ».',
      responderRole: 'Le Bocal — Pôle Relations Entreprises (Exemple de démonstration)',
      actionTaken:
        'Création d’une file prioritaire pour les départs sous 72h et mise à jour de la FAQ stages.',
      delegateCommentary:
        'Pensez à déposer vos conventions au moins 10 jours avant le début du stage ; en cas de blocage au-delà de 5 jours ouvrés, sollicitez Lucas Vernier.',
      isAuthorizedForPublication: true,
      authorizedAt: new Date(),
    },
  ]);

  // 5. Sondages et consultations étudiantes
  const futureDate1 = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const futureDate2 = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

  const createdPolls = await db
    .insert(polls)
    .values([
      {
        title: 'Horaires des ateliers d’entraide peer-learning en tronc commun',
        description:
          'Consultation pour définir le créneau le plus adapté aux sessions d’entraide organisées par les promotions avancées.',
        pollType: 'consultation',
        allowMultipleChoices: false,
        closesAt: futureDate1,
        status: 'open',
        resultsPublished: true,
      },
      {
        title: 'Priorité d’investissement vie étudiante — Trimestre prochain',
        description:
          'Vote consultatif sur l’équipement prioritaire à proposer au Bocal dans le cadre de l’enveloppe d’amélioration des espaces communs.',
        pollType: 'vote',
        allowMultipleChoices: false,
        closesAt: futureDate2,
        status: 'open',
        resultsPublished: true,
      },
      {
        title: 'Format préféré pour les comptes rendus des réunions avec le Bocal',
        description:
          'Scrutin clôturé afin de fixer la structure de publication sur 42 Agora.',
        pollType: 'poll',
        allowMultipleChoices: false,
        closesAt: pastDate,
        status: 'closed',
        resultsPublished: true,
      },
    ])
    .returning();

  await db.insert(pollOptions).values([
    { pollId: createdPolls[0].id, label: 'Mardi soir (18h30 – 20h30)', sortOrder: 1 },
    { pollId: createdPolls[0].id, label: 'Jeudi après-midi (14h00 – 16h00)', sortOrder: 2 },
    { pollId: createdPolls[0].id, label: 'Samedi après-midi (15h00 – 17h00)', sortOrder: 3 },

    { pollId: createdPolls[1].id, label: 'Casiers sécurisés supplémentaires près des clusters', sortOrder: 1 },
    { pollId: createdPolls[1].id, label: 'Micro-ondes et points d’eau chaude additionnels', sortOrder: 2 },
    { pollId: createdPolls[1].id, label: 'Cabines insonorisées pour entretiens de stage', sortOrder: 3 },

    { pollId: createdPolls[2].id, label: 'Synthèse structurée question / réponse / action', sortOrder: 1 },
    { pollId: createdPolls[2].id, label: 'Procès-verbal détaillé téléchargeable en PDF', sortOrder: 2 },
  ]);

  // 6. Actualités, comptes rendus & événements
  await db.insert(newsArticles).values([
    {
      slug: 'lancement-plateforme-42-agora',
      title: 'Ouverture de 42 Agora : un espace structuré pour vos demandes et le suivi Bocal',
      category: 'annonce',
      summary:
        'Présentation du fonctionnement indépendant de la plateforme, des garanties d’anonymat et du circuit de modération avant publication.',
      content:
        '42 Agora est un projet indépendant porté par la représentation étudiante. Son objectif est d’offrir à chaque étudiant un canal clair pour transmettre une situation, suivre collectivement les réponses officielles autorisées du Bocal et participer aux consultations du campus.\n\nChaque soumission reste strictement privée par défaut : aucune demande n’est publiée automatiquement sans relecture préalable et anonymisation des données personnelles par les délégués.',
      imageUrl: '/src/assets/images/news_forum_campus_1797541599178.jpg',
      eventDate: null,
      isPublished: true,
      authorName: 'Équipe des délégués — Projet 42 Agora',
    },
    {
      slug: 'compte-rendu-reunion-bocal-decembre',
      title: 'Compte rendu de la réunion mensuelle Délégués / Bocal — Décembre',
      category: 'compte_rendu',
      summary:
        'Point complet sur les créneaux d’examen du vendredi, les délais administratifs de stage et la maintenance des clusters.',
      content:
        'Lors de la rencontre mensuelle entre les représentants étudiants et les différents pôles du Bocal, trois dossiers principaux ont été abordés :\n\n1. Examens : ouverture d’une session pilote le vendredi matin.\n2. Stages : création d’un marquage prioritaire pour les départs sous 72h.\n3. Infrastructure : audit thermique du cluster E3 en cours.',
      imageUrl: null,
      eventDate: null,
      isPublished: true,
      authorName: 'Claire Moreau & Lucas Vernier',
    },
    {
      slug: 'permanence-ecoute-et-entraide',
      title: 'Permanences d’écoute et d’orientation administrative — Planning hebdomadaire',
      category: 'evenement',
      summary:
        'Retrouvez les créneaux de permanence des délégués pour discuter en présentiel ou planifier un rendez-vous individuel.',
      content:
        'Des permanences régulières sont assurées chaque semaine sur le campus. Vous pouvez venir sans rendez-vous ou réserver un créneau confidentiel directement depuis la page Contacter les délégués.',
      imageUrl: null,
      eventDate: 'Chaque mardi & jeudi · 14h–17h',
      isPublished: true,
      authorName: 'Maya Patel',
    },
    {
      slug: 'chantier-transparence-donnees-anonymat',
      title: 'Projet : Charte de transparence et limite technique de l’anonymat',
      category: 'projet',
      summary:
        'Documentation ouverte sur le stockage des codes secrets de suivi et les limites techniques des journaux réseau.',
      content:
        'Lorsqu’une demande est déposée en mode anonyme, aucun identifiant de compte n’est associé au dossier en base de données. Un code secret unique est généré puis haché côté serveur (SHA-256) afin de vous permettre de consulter l’avancement ultérieurement.\n\nPar transparence, nous rappelons qu’un anonymat réseau absolu ne dépend pas uniquement de l’application mais aussi de l’hébergement cloud et des en-têtes techniques HTTP ; aucune adresse IP n’est toutefois enregistrée dans la base de données de 42 Agora.',
      imageUrl: null,
      eventDate: null,
      isPublished: true,
      authorName: 'Karim Benali',
    },
  ]);
}
