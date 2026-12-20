import { Language } from '../types';

export interface TranslationDictionary {
  appName: string;
  tagline: string;
  nav: {
    dashboard: string;
    generalLedger: string;
    invoicing: string;
    reconciliation: string;
    portfolio: string;
    adminCenter: string;
    postgresLab: string;
    backendHub: string;
    settings: string;
    settingsBase: string;
  };
  overview: {
    cashBalance: string;
    monthlyBurn: string;
    annualRunRate: string;
    runwayMonths: string;
    cashFlowForecast: string;
    historicalActuals: string;
    aiProjected: string;
    copilotAlert: string;
    quickReconcile: string;
    recentActivity: string;
  };
  ledger: {
    title: string;
    subtitle: string;
    newEntry: string;
    balanceStatus: string;
    balanced: string;
    unbalanced: string;
    entryNumber: string;
    account: string;
    type: string;
    debit: string;
    credit: string;
    status: string;
    jsonbMeta: string;
    totalDebits: string;
    totalCredits: string;
  };
  invoicing: {
    title: string;
    subtitle: string;
    createInvoice: string;
    invoiceNumber: string;
    client: string;
    dueDate: string;
    amount: string;
    status: string;
    paid: string;
    pending: string;
    overdue: string;
    draft: string;
  };
  reconciliation: {
    title: string;
    subtitle: string;
    unmatchedItems: string;
    autoReconcileAll: string;
    bankTransaction: string;
    ledgerMatch: string;
    confidence: string;
    action: string;
    match: string;
    dismiss: string;
  };
  postgres: {
    title: string;
    subtitle: string;
    jsonbDeepDive: string;
    runQuery: string;
    ginIndexNotice: string;
    queryLatency: string;
  };
  backendHub: {
    title: string;
    subtitle: string;
    javaSpring: string;
    pythonFastApi: string;
    activeEngine: string;
    switchEngine: string;
    testApi: string;
  };
  roles: {
    admin: string;
    member: string;
    client: string;
    accountant?: string;
    viewer?: string;
  };
  common: {
    save: string;
    cancel: string;
    close: string;
    search: string;
    filter: string;
    download: string;
    copy: string;
    copied: string;
    currency: string;
    language: string;
    role: string;
    active: string;
    viewJsonb: string;
  };
}

export const translations: Record<Language, TranslationDictionary> = {
  en: {
    appName: 'Modern Ledger & Copilot',
    tagline: 'Dual-Backend Autonomous General Ledger & PostgreSQL Intelligence',
    nav: {
      dashboard: 'Overview & Forecast',
      generalLedger: 'General Ledger',
      invoicing: 'Invoicing & AR',
      reconciliation: 'AI Reconciliation',
      portfolio: 'Portfolio Portal',
      adminCenter: 'Admin Control Center',
      postgresLab: 'PostgreSQL JSONB Lab',
      backendHub: 'Dual Backend Hub',
      settings: 'Settings & RBAC',
      settingsBase: 'Settings',
    },
    overview: {
      cashBalance: 'Operating Cash Balance',
      monthlyBurn: 'Net Monthly Burn',
      annualRunRate: 'Annual Run-Rate (ARR)',
      runwayMonths: 'Cash Runway',
      cashFlowForecast: '30-Day Predictive Cash Flow & Inflow Forecast',
      historicalActuals: 'Historical Cleared',
      aiProjected: 'AI Inflow/Outflow Projection',
      copilotAlert: 'Copilot Detected 3 unlinked Stripe deposits ($18,450.00). Match confidence 98.4%.',
      quickReconcile: 'Auto-Reconcile Batch',
      recentActivity: 'Verified Ledger Transactions',
    },
    ledger: {
      title: 'General Ledger & Journal Entries',
      subtitle: 'Double-entry accounting with real-time balance invariants and deep JSONB dimensional tagging.',
      newEntry: 'Post Journal Entry',
      balanceStatus: 'Mathematical Equilibrium',
      balanced: 'Ledger in Exact Balance (Δ $0.00)',
      unbalanced: 'Imbalance Detected',
      entryNumber: 'Entry #',
      account: 'Account',
      type: 'Side',
      debit: 'Debit',
      credit: 'Credit',
      status: 'Status',
      jsonbMeta: 'JSONB Dimensions',
      totalDebits: 'Total Debits',
      totalCredits: 'Total Credits',
    },
    invoicing: {
      title: 'Accounts Receivable & Invoicing',
      subtitle: 'Client billing with nested JSONB line items, multi-currency conversion, and tax automation.',
      createInvoice: 'Generate New Invoice',
      invoiceNumber: 'Invoice #',
      client: 'Billed Client',
      dueDate: 'Due Date',
      amount: 'Total Due',
      status: 'Payment Status',
      paid: 'Paid',
      pending: 'Pending',
      overdue: 'Overdue',
      draft: 'Draft',
    },
    reconciliation: {
      title: 'AI Copilot Reconciliation Center',
      subtitle: 'Automated bank-feed matching driven by semantic pattern matching and transaction hash analysis.',
      unmatchedItems: 'Unreconciled Feed Items',
      autoReconcileAll: 'Auto-Reconcile 3 Confident Matches',
      bankTransaction: 'Bank Statement Item',
      ledgerMatch: 'Suggested Ledger Entry',
      confidence: 'Match Confidence',
      action: 'Verification Action',
      match: 'Approve & Link',
      dismiss: 'Ignore',
    },
    postgres: {
      title: 'PostgreSQL JSONB Architecture Lab',
      subtitle: 'Inspect live GIN-indexed JSONB expressions, containment operators (@>), and path queries.',
      jsonbDeepDive: 'Execute Advanced PostgreSQL JSONB Queries',
      runQuery: 'Run SQL Query',
      ginIndexNotice: 'GIN index active: CREATE INDEX ix_ledger_meta_gin ON ledger_entries USING GIN (metadata jsonb_path_ops);',
      queryLatency: 'Execution plan latency',
    },
    backendHub: {
      title: 'Dual-Backend Architecture & Implementation',
      subtitle: 'Complete production source code for Java 25 / Spring Boot 4 and Python 3 / FastAPI.',
      javaSpring: 'Java 25 + Spring Boot 4',
      pythonFastApi: 'Python 3 + FastAPI',
      activeEngine: 'Live Emulated Backend Engine',
      switchEngine: 'Toggle Active Backend',
      testApi: 'Interactive REST API Explorer',
    },
    roles: {
      admin: 'Enterprise Admin',
      member: 'Operations Member',
      client: 'Client Portal',
      accountant: 'Senior Controller / Accountant',
      viewer: 'Auditor (Read-Only)',
    },
    common: {
      save: 'Save Changes',
      cancel: 'Cancel',
      close: 'Close',
      search: 'Search records...',
      filter: 'Filter',
      download: 'Export / Download',
      copy: 'Copy Source Code',
      copied: 'Copied to Clipboard!',
      currency: 'Currency',
      language: 'Language',
      role: 'Role',
      active: 'Active',
      viewJsonb: 'View JSONB Payload',
    },
  },
  es: {
    appName: 'Modern Ledger & Copilot',
    tagline: 'Libro Mayor Autónomo con Backend Dual e Inteligencia PostgreSQL',
    nav: {
      dashboard: 'Resumen y Pronóstico',
      generalLedger: 'Libro Mayor',
      invoicing: 'Facturación y CxC',
      reconciliation: 'Conciliación IA',
      portfolio: 'Portal de Portafolio',
      adminCenter: 'Panel de Administración',
      postgresLab: 'Laboratorio PostgreSQL JSONB',
      backendHub: 'Centro Backend Dual',
      settings: 'Ajustes y RBAC',
      settingsBase: 'Ajustes',
    },
    overview: {
      cashBalance: 'Saldo de Caja Operativa',
      monthlyBurn: 'Consumo Neto Mensual',
      annualRunRate: 'Tasa de Ejecución Anual (ARR)',
      runwayMonths: 'Meses de Pista',
      cashFlowForecast: 'Pronóstico Predictivo de Flujo a 30 Días',
      historicalActuals: 'Histórico Liquidado',
      aiProjected: 'Proyección IA de Flujos',
      copilotAlert: 'Copilot detectó 3 depósitos de Stripe ($18,450.00). Confianza 98.4%.',
      quickReconcile: 'Conciliar por Lote',
      recentActivity: 'Transacciones Verificadas',
    },
    ledger: {
      title: 'Libro Mayor y Asientos Contables',
      subtitle: 'Contabilidad por partida doble con invariantes y etiquetas dimensionales JSONB.',
      newEntry: 'Crear Asiento Contable',
      balanceStatus: 'Equilibrio Matemático',
      balanced: 'Libro en Balance Exacto (Δ $0.00)',
      unbalanced: 'Desbalance Detectado',
      entryNumber: 'Asiento #',
      account: 'Cuenta',
      type: 'Lado',
      debit: 'Débito',
      credit: 'Crédito',
      status: 'Estado',
      jsonbMeta: 'Dimensiones JSONB',
      totalDebits: 'Total Débitos',
      totalCredits: 'Total Créditos',
    },
    invoicing: {
      title: 'Cuentas por Cobrar y Facturación',
      subtitle: 'Facturación con líneas anidadas en JSONB, multimoneda y automatización fiscal.',
      createInvoice: 'Generar Factura',
      invoiceNumber: 'Factura #',
      client: 'Cliente',
      dueDate: 'Vencimiento',
      amount: 'Total',
      status: 'Estado',
      paid: 'Pagada',
      pending: 'Pendiente',
      overdue: 'Vencida',
      draft: 'Borrador',
    },
    reconciliation: {
      title: 'Centro de Conciliación con IA',
      subtitle: 'Cruce bancario automatizado con coincidencia semántica y hashes transaccionales.',
      unmatchedItems: 'Movimientos Pendientes',
      autoReconcileAll: 'Auto-Conciliar 3 Movimientos',
      bankTransaction: 'Extracto Bancario',
      ledgerMatch: 'Asiento Sugerido',
      confidence: 'Confianza',
      action: 'Acción',
      match: 'Aprobar y Vincular',
      dismiss: 'Omitir',
    },
    postgres: {
      title: 'Laboratorio de Arquitectura PostgreSQL JSONB',
      subtitle: 'Inspeccione operadores de contención (@>), índices GIN y consultas de rutas JSONB.',
      jsonbDeepDive: 'Ejecutar Consultas Avanzadas JSONB',
      runQuery: 'Ejecutar SQL',
      ginIndexNotice: 'Índice GIN activo: CREATE INDEX ix_ledger_meta_gin ON ledger_entries USING GIN (metadata jsonb_path_ops);',
      queryLatency: 'Latencia del plan de ejecución',
    },
    backendHub: {
      title: 'Arquitectura Dual de Backend',
      subtitle: 'Código fuente de producción para Java 25 / Spring Boot 4 y Python 3 / FastAPI.',
      javaSpring: 'Java 25 + Spring Boot 4',
      pythonFastApi: 'Python 3 + FastAPI',
      activeEngine: 'Motor Backend Emulado',
      switchEngine: 'Alternar Backend Activo',
      testApi: 'Explorador REST API Interactivo',
    },
    roles: {
      admin: 'Administrador Enterprise',
      member: 'Miembro de Operaciones',
      client: 'Portal del Cliente',
      accountant: 'Contador Principal',
      viewer: 'Auditor (Solo Lectura)',
    },
    common: {
      save: 'Guardar Cambios',
      cancel: 'Cancelar',
      close: 'Cerrar',
      search: 'Buscar registros...',
      filter: 'Filtrar',
      download: 'Exportar / Descargar',
      copy: 'Copiar Código',
      copied: '¡Copiado al portapapeles!',
      currency: 'Moneda',
      language: 'Idioma',
      role: 'Rol',
      active: 'Activo',
      viewJsonb: 'Ver Payload JSONB',
    },
  },
  fr: {
    appName: 'Modern Ledger & Copilot',
    tagline: 'Grand Livre Autonome à Double Backend et Intelligence PostgreSQL',
    nav: {
      dashboard: 'Aperçu & Prévisions',
      generalLedger: 'Grand Livre',
      invoicing: 'Facturation & Créances',
      reconciliation: 'Rapprochement IA',
      portfolio: 'Portail Portefeuille',
      adminCenter: 'Centre d’Administration',
      postgresLab: 'Labo PostgreSQL JSONB',
      backendHub: 'Hub Double Backend',
      settings: 'Paramètres & RBAC',
      settingsBase: 'Paramètres',
    },
    overview: {
      cashBalance: 'Trésorerie Opérationnelle',
      monthlyBurn: 'Consommation Nette Mensuelle',
      annualRunRate: 'Taux Annuel Récurrent (ARR)',
      runwayMonths: 'Autonomie Financière',
      cashFlowForecast: 'Flux de Trésorerie Prédictif à 30 Jours',
      historicalActuals: 'Historique Vérifié',
      aiProjected: 'Projection IA Entrées/Sorties',
      copilotAlert: 'Copilot a détecté 3 dépôts Stripe ($18 450,00). Confiance 98,4%.',
      quickReconcile: 'Rapprochement Automatique',
      recentActivity: 'Transactions Enregistrées',
    },
    ledger: {
      title: 'Grand Livre & Écritures Comptables',
      subtitle: 'Comptabilité en partie double avec équilibre invariant et balisage JSONB.',
      newEntry: 'Nouvelle Écriture',
      balanceStatus: 'Équilibre Mathématique',
      balanced: 'Grand Livre Équilibré (Δ 0,00 $)',
      unbalanced: 'Déséquilibre Détecté',
      entryNumber: 'N° Écriture',
      account: 'Compte',
      type: 'Sens',
      debit: 'Débit',
      credit: 'Crédit',
      status: 'Statut',
      jsonbMeta: 'Dimensions JSONB',
      totalDebits: 'Total Débits',
      totalCredits: 'Total Crédits',
    },
    invoicing: {
      title: 'Comptabilité Clients & Facturation',
      subtitle: 'Facturation avec lignes JSONB imbriquées, multi-devises et TVA automatisée.',
      createInvoice: 'Créer une Facture',
      invoiceNumber: 'Facture N°',
      client: 'Client',
      dueDate: 'Date d’échéance',
      amount: 'Montant Total',
      status: 'Statut',
      paid: 'Payée',
      pending: 'En attente',
      overdue: 'En retard',
      draft: 'Brouillon',
    },
    reconciliation: {
      title: 'Centre de Rapprochement IA',
      subtitle: 'Rapprochement bancaire automatisé avec analyse sémantique des flux.',
      unmatchedItems: 'Lignes Non Rapprochées',
      autoReconcileAll: 'Rapprocher les 3 Lignes',
      bankTransaction: 'Relevé Bancaire',
      ledgerMatch: 'Écriture Proposée',
      confidence: 'Confiance',
      action: 'Action',
      match: 'Valider & Lier',
      dismiss: 'Ignorer',
    },
    postgres: {
      title: 'Laboratoire Architecture PostgreSQL JSONB',
      subtitle: 'Inspectez les opérateurs de contenance (@>), index GIN et requêtes SQL JSONB.',
      jsonbDeepDive: 'Exécuter Requêtes Avancées JSONB',
      runQuery: 'Lancer Requête SQL',
      ginIndexNotice: 'Index GIN actif: CREATE INDEX ix_ledger_meta_gin ON ledger_entries USING GIN (metadata jsonb_path_ops);',
      queryLatency: 'Latence du plan d’exécution',
    },
    backendHub: {
      title: 'Architecture & Implémentation Double Backend',
      subtitle: 'Code source prêt pour la production en Java 25 / Spring Boot 4 et Python 3 / FastAPI.',
      javaSpring: 'Java 25 + Spring Boot 4',
      pythonFastApi: 'Python 3 + FastAPI',
      activeEngine: 'Moteur Backend Émulé',
      switchEngine: 'Basculer de Backend',
      testApi: 'Explorateur API REST Interactif',
    },
    roles: {
      admin: 'Administrateur Enterprise',
      member: 'Membre Opérationnel',
      client: 'Portail Client',
      accountant: 'Contrôleur / Comptable Principal',
      viewer: 'Auditeur (Lecture Seule)',
    },
    common: {
      save: 'Enregistrer',
      cancel: 'Annuler',
      close: 'Fermer',
      search: 'Rechercher...',
      filter: 'Filtrer',
      download: 'Exporter',
      copy: 'Copier le Code',
      copied: 'Copié dans le presse-papier !',
      currency: 'Devise',
      language: 'Langue',
      role: 'Rôle',
      active: 'Actif',
      viewJsonb: 'Voir Payload JSONB',
    },
  },
  de: {
    appName: 'Modern Ledger & Copilot',
    tagline: 'Autonomes Hauptbuch mit Dual-Backend & PostgreSQL-Intelligenz',
    nav: {
      dashboard: 'Übersicht & Prognose',
      generalLedger: 'Hauptbuch',
      invoicing: 'Rechnungen & Debitoren',
      reconciliation: 'KI-Abstimmung',
      portfolio: 'Portfolio-Portal',
      adminCenter: 'Admin-Zentrale',
      postgresLab: 'PostgreSQL JSONB Labor',
      backendHub: 'Dual-Backend Hub',
      settings: 'Einstellungen & RBAC',
      settingsBase: 'Einstellungen',
    },
    overview: {
      cashBalance: 'Operative Liquidität',
      monthlyBurn: 'Monatliche Burn-Rate',
      annualRunRate: 'Jährliche Run-Rate (ARR)',
      runwayMonths: 'Runway (Monate)',
      cashFlowForecast: '30-Tage Cashflow- und Zuflussprognose',
      historicalActuals: 'Historisch verbucht',
      aiProjected: 'KI-Prognose Zu-/Abflüsse',
      copilotAlert: 'Copilot erkannte 3 unverbuchte Stripe-Eingänge ($18.450,00). Übereinstimmung 98,4%.',
      quickReconcile: 'Stapel automatisch abgleichen',
      recentActivity: 'Verifizierte Hauptbuchbuchungen',
    },
    ledger: {
      title: 'Hauptbuch & Journalbuchungen',
      subtitle: 'Doppelte Buchführung mit Echtzeit-Gleichgewicht und flexiblen JSONB-Dimensionen.',
      newEntry: 'Journalbuchung anlegen',
      balanceStatus: 'Mathematisches Gleichgewicht',
      balanced: 'Buchhaltung im Gleichgewicht (Δ $0,00)',
      unbalanced: 'Ungleichgewicht festgestellt',
      entryNumber: 'Buchung #',
      account: 'Konto',
      type: 'Seite',
      debit: 'Soll',
      credit: 'Haben',
      status: 'Status',
      jsonbMeta: 'JSONB-Dimensionen',
      totalDebits: 'Summe Soll',
      totalCredits: 'Summe Haben',
    },
    invoicing: {
      title: 'Debitoren & Rechnungswesen',
      subtitle: 'Rechnungsstellung mit verschachtelten JSONB-Positionen und Steuerautomation.',
      createInvoice: 'Neue Rechnung erstellen',
      invoiceNumber: 'Rechnung #',
      client: 'Kunde',
      dueDate: 'Fälligkeit',
      amount: 'Gesamtbetrag',
      status: 'Zahlungsstatus',
      paid: 'Bezahlt',
      pending: 'Ausstehend',
      overdue: 'Überfällig',
      draft: 'Entwurf',
    },
    reconciliation: {
      title: 'KI-gestützte Bankabstimmung',
      subtitle: 'Automatische Zuordnung von Bankdaten durch semantische Mustererkennung.',
      unmatchedItems: 'Offene Bankposten',
      autoReconcileAll: '3 Posten automatisch buchen',
      bankTransaction: 'Bankkontoauszug',
      ledgerMatch: 'Vorgeschlagene Buchung',
      confidence: 'Konfidenz',
      action: 'Aktion',
      match: 'Freigeben & Zuordnen',
      dismiss: 'Verwerfen',
    },
    postgres: {
      title: 'PostgreSQL JSONB Architektur-Labor',
      subtitle: 'Live-Tests von GIN-Indizes, Enthaltenseins-Operatoren (@>) und Pfadabfragen.',
      jsonbDeepDive: 'Fortgeschrittene JSONB-Abfragen ausführen',
      runQuery: 'SQL-Abfrage starten',
      ginIndexNotice: 'GIN-Index aktiv: CREATE INDEX ix_ledger_meta_gin ON ledger_entries USING GIN (metadata jsonb_path_ops);',
      queryLatency: 'Ausführungsplan-Latenz',
    },
    backendHub: {
      title: 'Dual-Backend Architektur & Sourcecode',
      subtitle: 'Produktionsreifer Code für Java 25 / Spring Boot 4 und Python 3 / FastAPI.',
      javaSpring: 'Java 25 + Spring Boot 4',
      pythonFastApi: 'Python 3 + FastAPI',
      activeEngine: 'Emulierter Backend-Server',
      switchEngine: 'Aktives Backend wechseln',
      testApi: 'Interaktiver REST-API-Tester',
    },
    roles: {
      admin: 'Unternehmens-Administrator',
      member: 'Operations-Mitglied',
      client: 'Kundenportal',
      accountant: 'Leitender Buchhalter',
      viewer: 'Wirtschaftsprüfer (Nur Lesen)',
    },
    common: {
      save: 'Speichern',
      cancel: 'Abbrechen',
      close: 'Schließen',
      search: 'Suchen...',
      filter: 'Filtern',
      download: 'Exportieren',
      copy: 'Quellcode kopieren',
      copied: 'In die Zwischenablage kopiert!',
      currency: 'Währung',
      language: 'Sprache',
      role: 'Rolle',
      active: 'Aktiv',
      viewJsonb: 'JSONB-Payload anzeigen',
    },
  },
  ja: {
    appName: 'Modern Ledger & Copilot',
    tagline: 'デュアルバックエンド自律型総勘定元帳 & PostgreSQLインテリジェンス',
    nav: {
      dashboard: '概要 & キャッシュ予測',
      generalLedger: '総勘定元帳',
      invoicing: '請求書 & 売掛金',
      reconciliation: 'AI自動消込',
      portfolio: 'ポートフォリオポータル',
      adminCenter: '管理者コントロールセンター',
      postgresLab: 'PostgreSQL JSONBラボ',
      backendHub: 'デュアルバックエンド',
      settings: '設定 & 権限管理',
      settingsBase: '設定',
    },
    overview: {
      cashBalance: '営業資金残高',
      monthlyBurn: '月次純バーンレート',
      annualRunRate: '年間経常収益 (ARR)',
      runwayMonths: '資金継続月数 (ランウェイ)',
      cashFlowForecast: '30日間キャッシュフロー予測',
      historicalActuals: '確定実績',
      aiProjected: 'AI予測収支',
      copilotAlert: '未照合のStripe入金3件 ($18,450.00) を検出。照合一致率 98.4%。',
      quickReconcile: '一括自動照合を実行',
      recentActivity: '確定済み元帳仕訳',
    },
    ledger: {
      title: '総勘定元帳 & 仕訳帳',
      subtitle: 'リアルタイム貸借一致検証とJSONB多次元メタデータによる複式簿記管理。',
      newEntry: '新規仕訳の起票',
      balanceStatus: '貸借一致状況',
      balanced: '貸借完全一致 (差額 $0.00)',
      unbalanced: '不均衡が検出されました',
      entryNumber: '仕訳番号',
      account: '勘定科目',
      type: '区分',
      debit: '借方',
      credit: '貸方',
      status: '状態',
      jsonbMeta: 'JSONB属性',
      totalDebits: '借方合計',
      totalCredits: '貸方合計',
    },
    invoicing: {
      title: '売掛金管理 & 請求書発行',
      subtitle: 'ネストされたJSONB品目、複数通貨換算、自動税率計算に対応。',
      createInvoice: '新規請求書作成',
      invoiceNumber: '請求書番号',
      client: '請求先顧客',
      dueDate: '支払期日',
      amount: '合計金額',
      status: '入金状況',
      paid: '支払済',
      pending: '未決済',
      overdue: '期限超過',
      draft: '下書き',
    },
    reconciliation: {
      title: 'AIコパイロット自動消込センター',
      subtitle: 'セマンティック分析とトランザクションハッシュによる自動入出金照合。',
      unmatchedItems: '未照合明細',
      autoReconcileAll: '候補3件を一括消込',
      bankTransaction: '銀行取引明細',
      ledgerMatch: '推奨仕訳データ',
      confidence: '一致信頼度',
      action: '承認アクション',
      match: '承認して関連付け',
      dismiss: '除外',
    },
    postgres: {
      title: 'PostgreSQL JSONBアーキテクチャラボ',
      subtitle: 'GINインデックス、包含演算子 (@>)、JSONBパス抽出クエリをリアルタイム検証。',
      jsonbDeepDive: '高度なJSONBクエリの実行',
      runQuery: 'SQLクエリを実行',
      ginIndexNotice: 'GINインデックス稼働中: CREATE INDEX ix_ledger_meta_gin ON ledger_entries USING GIN (metadata jsonb_path_ops);',
      queryLatency: '実行計画レイテンシ',
    },
    backendHub: {
      title: 'デュアルバックエンド構成 & コードハブ',
      subtitle: 'Java 25 / Spring Boot 4 および Python 3 / FastAPI の本番ソースコード完備。',
      javaSpring: 'Java 25 + Spring Boot 4',
      pythonFastApi: 'Python 3 + FastAPI',
      activeEngine: '現在稼働中のエミュレーション',
      switchEngine: 'バックエンド切替',
      testApi: 'インタラクティブREST APIテスター',
    },
    roles: {
      admin: 'エンタープライズ管理者',
      member: '運用オペレーション担当',
      client: '顧客ポータル',
      accountant: '主任公認会計士',
      viewer: '監査員 (閲覧のみ)',
    },
    common: {
      save: '変更を保存',
      cancel: 'キャンセル',
      close: '閉じる',
      search: '仕訳・明細を検索...',
      filter: 'フィルター',
      download: 'エクスポート',
      copy: 'ソースコードをコピー',
      copied: 'クリップボードにコピーしました！',
      currency: '通貨',
      language: '言語',
      role: 'ロール',
      active: '有効',
      viewJsonb: 'JSONBペイロードを確認',
    },
  },
};
