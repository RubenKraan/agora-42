export type Lang = 'fr' | 'en';

export const copy = {
  fr: {
    nav: {
      requests: 'Suivi demandes',
      bocal: 'Questions Bocal',
      delegates: 'Délégués',
      polls: 'Sondages',
      news: 'Actualités',
      submitCta: 'Faire une demande',
      studentSpace: 'Espace étudiant',
      adminDashboard: 'Administration délégués',
      signIn: 'Connexion Google',
      signOut: 'Déconnexion',
    },
    home: {
      kicker: 'Projet indépendant de représentation étudiante · 42 Paris',
      heroTitle: 'Faire entendre chaque voix étudiante, en toute transparence.',
      heroSubtitle:
        '42 Agora centralise vos demandes individuelles ou collectives, protège votre anonymat et publie les réponses officielles autorisées du Bocal.',
      ctaSubmit: 'Faire une demande',
      ctaContact: 'Contacter les délégués',
      statTotal: 'Demandes traitées',
      statResolved: 'Dossiers résolus',
      statBocal: 'Questions au Bocal',
      statPolls: 'Consultations actives',
      delegatesTitle: 'Vos délégués étudiants',
      delegatesSub: 'Une équipe élue et indépendante pour porter vos sujets auprès du Bocal.',
      recentRequestsTitle: 'Dernières demandes publiques',
      recentResponsesTitle: 'Dernières réponses publiées du Bocal',
      recentNewsTitle: 'Actualités et comptes rendus',
      viewAll: 'Tout consulter',
    },
    footer: {
      disclaimer:
        '42 Agora est un projet indépendant porté par la représentation étudiante de 42 Paris. Les données initiales marquées comme exemples sont fournies à titre de démonstration.',
      privacy:
        'Aucune demande publique n’est mise en ligne sans relecture préalable. Mode anonyme sans stockage d’identité nominative.',
    },
  },
  en: {
    nav: {
      requests: 'Requests',
      bocal: 'Bocal Q&A',
      delegates: 'Delegates',
      polls: 'Polls',
      news: 'News',
      submitCta: 'Submit request',
      studentSpace: 'Student space',
      adminDashboard: 'Delegate admin',
      signIn: 'Google Sign-in',
      signOut: 'Sign out',
    },
    home: {
      kicker: 'Independent student representation project · 42 Paris',
      heroTitle: 'Amplifying every student voice with clarity and accountability.',
      heroSubtitle:
        '42 Agora centralizes student requests, protects anonymous submissions, and publishes authorized official responses from the Bocal.',
      ctaSubmit: 'Submit a request',
      ctaContact: 'Contact delegates',
      statTotal: 'Submitted requests',
      statResolved: 'Resolved cases',
      statBocal: 'Bocal questions',
      statPolls: 'Active polls',
      delegatesTitle: 'Student delegates',
      delegatesSub: 'An elected independent team representing students in discussions with the Bocal.',
      recentRequestsTitle: 'Latest approved public requests',
      recentResponsesTitle: 'Latest authorized Bocal responses',
      recentNewsTitle: 'News and meeting minutes',
      viewAll: 'View all',
    },
    footer: {
      disclaimer:
        '42 Agora is an independent student representation initiative for 42 Paris. Sample records labeled as demonstrations are provided for preview.',
      privacy:
        'No public request is published without moderation. Anonymous mode stores zero personal identity.',
    },
  },
} as const;
