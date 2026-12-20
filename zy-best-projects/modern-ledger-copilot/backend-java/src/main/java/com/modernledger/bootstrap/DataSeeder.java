package com.modernledger.bootstrap;

import com.modernledger.entity.AiInsight;
import com.modernledger.entity.AlertRule;
import com.modernledger.entity.BankFeedTransaction;
import com.modernledger.entity.ClientProfile;
import com.modernledger.entity.Invoice;
import com.modernledger.entity.LedgerEntry;
import com.modernledger.entity.MemberProfile;
import com.modernledger.entity.PortfolioItem;
import com.modernledger.entity.UserEntity;
import com.modernledger.entity.WaitingListItem;
import com.modernledger.repository.AiInsightRepository;
import com.modernledger.repository.AlertRuleRepository;
import com.modernledger.repository.BankFeedRepository;
import com.modernledger.repository.ClientRepository;
import com.modernledger.repository.InvoiceRepository;
import com.modernledger.repository.LedgerRepository;
import com.modernledger.repository.MemberRepository;
import com.modernledger.repository.PortfolioItemRepository;
import com.modernledger.repository.UserRepository;
import com.modernledger.repository.WaitingListRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Seeds the database with the same dataset the frontend mock store uses,
 * so the React client and this backend show identical data out of the box.
 */
@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);
    private static final DateTimeFormatter TS = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final DateTimeFormatter TS_SHORT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final JsonMapper JSON_MAPPER = JsonMapper.builder().build();
    private static final TypeReference<Map<String, Object>> JSON_MAP = new TypeReference<>() {};

    private final UserRepository userRepository;
    private final ClientRepository clientRepository;
    private final MemberRepository memberRepository;
    private final LedgerRepository ledgerRepository;
    private final BankFeedRepository bankFeedRepository;
    private final InvoiceRepository invoiceRepository;
    private final AiInsightRepository aiInsightRepository;
    private final AlertRuleRepository alertRuleRepository;
    private final WaitingListRepository waitingListRepository;
    private final PortfolioItemRepository portfolioItemRepository;
    private final PasswordEncoder passwordEncoder;

    public DataSeeder(UserRepository userRepository,
                      ClientRepository clientRepository,
                      MemberRepository memberRepository,
                      LedgerRepository ledgerRepository,
                      BankFeedRepository bankFeedRepository,
                      InvoiceRepository invoiceRepository,
                      AiInsightRepository aiInsightRepository,
                      AlertRuleRepository alertRuleRepository,
                      WaitingListRepository waitingListRepository,
                      PortfolioItemRepository portfolioItemRepository,
                      PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.clientRepository = clientRepository;
        this.memberRepository = memberRepository;
        this.ledgerRepository = ledgerRepository;
        this.bankFeedRepository = bankFeedRepository;
        this.invoiceRepository = invoiceRepository;
        this.aiInsightRepository = aiInsightRepository;
        this.alertRuleRepository = alertRuleRepository;
        this.waitingListRepository = waitingListRepository;
        this.portfolioItemRepository = portfolioItemRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedUsers();
        if (clientRepository.count() > 0) {
            log.info("Database already seeded; skipping domain dataset.");
            return;
        }
        seedMembersAndClients();
        seedLedgerEntries();
        seedBankFeed();
        seedInvoices();
        seedInsights();
        seedAlertRules();
        seedWaitingList();
        seedPortfolio();
        log.info("Seeded Modern Ledger demo dataset.");
    }

    private void seedUsers() {
        if (userRepository.count() > 0) {
            return;
        }
        UUID client1 = uuid("client-1");

        UserEntity admin = new UserEntity();
        admin.setUsername("admin@modernledger.com");
        admin.setPasswordHash(passwordEncoder.encode("admin123"));
        admin.setDisplayName("Sarah Lin (System Administrator)");
        admin.setRoles(UserEntity.ROLE_ADMIN);
        userRepository.save(admin);

        UserEntity member = new UserEntity();
        member.setUsername("elena.vance@modernledger.com");
        member.setPasswordHash(passwordEncoder.encode("member123"));
        member.setDisplayName("Elena Vance (Portfolio Manager)");
        member.setRoles(UserEntity.ROLE_MEMBER);
        userRepository.save(member);

        UserEntity client = new UserEntity();
        client.setUsername("client@apexhorizon.com");
        client.setPasswordHash(passwordEncoder.encode("client123"));
        client.setDisplayName("Apex Horizon Capital (Client Portal)");
        client.setRoles(UserEntity.ROLE_CLIENT);
        client.setClientId(client1);
        userRepository.save(client);
    }

    private void seedMembersAndClients() {
        MemberProfile.MemberRights elenaRights = new MemberProfile.MemberRights();
        setAll(elenaRights, true);

        MemberProfile.MemberRights marcusRights = rights(
                "canEditPortfolio", "canAddPortfolioItems", "canRebalancePortfolio", "canInspectJsonbMetadata", "canManageInvoices");

        MemberProfile.MemberRights ariaRights = rights(
                "canAddPortfolioItems", "canReconcileFeeds");

        MemberProfile m1 = member("member-1", "Elena Vance", "elena.vance@modernledger.com",
                "Senior Portfolio Manager", MemberProfile.MemberStatus.ACTIVE, 2, elenaRights);
        MemberProfile m2 = member("member-2", "Marcus Chen", "marcus.chen@modernledger.com",
                "Client Account Specialist", MemberProfile.MemberStatus.ACTIVE, 1, marcusRights);
        MemberProfile m3 = member("member-3", "Aria Montgomery", "aria.m@modernledger.com",
                "Associate Operations Analyst", MemberProfile.MemberStatus.PENDING, 1, ariaRights);
        MemberProfile m4 = member("member-4", "Julian Sterling", "julian.sterling@modernledger.com",
                "Quantitative Trading Strategist", MemberProfile.MemberStatus.SUSPENDED, 0,
                new MemberProfile.MemberRights());
        memberRepository.saveAll(List.of(m1, m2, m3, m4));

        clientRepository.saveAll(List.of(
                client("client-1", "Apex Horizon Capital", "finance@apexhorizon.com",
                        ClientProfile.ClientStatus.ACTIVE, m1, "Institutional",
                        "48500000", true, "2024-03-15"),
                client("client-2", "CloudScale Technologies Corp", "billing@cloudscale.io",
                        ClientProfile.ClientStatus.ACTIVE, m2, "Enterprise",
                        "12200000", true, "2025-01-20"),
                client("client-3", "Hyperion Robotics K.K.", "accounting@hyperion-bot.jp",
                        ClientProfile.ClientStatus.PENDING_KYC, m1, "Growth",
                        "4500000", false, "2026-06-10"),
                client("client-4", "Vanguard Quantum Ventures", "ops@vanguardquantum.com",
                        ClientProfile.ClientStatus.IN_REVIEW, m3, "Enterprise",
                        "28000000", true, "2026-08-01")
        ));
    }

    private void seedLedgerEntries() {
        List<LedgerEntry> entries = List.of(
                entry("JE-2026-0841", "2026-09-19 09:14:22", "1010-00",
                        "Operating Cash Account (Silicon Valley Bank)", "ASSETS",
                        "Stripe SaaS Enterprise Settlement - Batch #9921", "DEBIT", "18450.00", "CLEARED",
                        null, null, """
                        {"department":"Revenue & Growth","cost_center":"CC-REV-01","project_id":"PRJ-SAAS-CORE",
                         "tax_nexus":"US-CA","tax_code":"SAAS-DIGITAL-SVC","tax_rate":0.0825,
                         "vendor_meta":{"stripe_charge_id":"ch_3M4o9qLkd831Xy001","country_iso":"USA"},
                         "audit_trail":{"approved_by":"automated_copilot@system.internal","ip_address":"10.240.12.8","risk_score":0.02},
                         "ai_copilot":{"confidence":0.984,"suggested_category":"Direct Subscription Revenue","anomaly_detected":false},
                         "custom_tags":["recurring_mrr","stripe_connect","enterprise"],
                         "line_items":[
                           {"description":"Cloud Platform Subscription (Annual Tier 3)","quantity":1,"unit_price":15000.00,"total":15000.00,"sku":"SKU-SUB-ENT-03"},
                           {"description":"Dedicated AI Inference Quota Addon","quantity":23,"unit_price":150.00,"total":3450.00,"sku":"SKU-AI-QUOTA"}]}"""),
                entry("JE-2026-0841", "2026-09-19 09:14:22", "4010-00",
                        "Earned SaaS Subscription Revenue", "REVENUE",
                        "Recognized Subscription Income - Stripe Settlement", "CREDIT", "18450.00", "CLEARED",
                        null, null, """
                        {"department":"Revenue & Growth","cost_center":"CC-REV-01","project_id":"PRJ-SAAS-CORE",
                         "tax_nexus":"US-CA",
                         "audit_trail":{"approved_by":"automated_copilot@system.internal","risk_score":0.02},
                         "custom_tags":["gaap_recognized","asc_606_compliant"]}"""),
                entry("JE-2026-0842", "2026-09-18 14:30:10", "6120-00",
                        "Cloud Infrastructure & Compute Expenses", "EXPENSE",
                        "Google Cloud Platform Kubernetes & GPU Cluster Usage", "DEBIT", "14280.50", "CLEARED",
                        null, null, """
                        {"department":"Engineering & Infrastructure","cost_center":"CC-ENG-INFRA","project_id":"PRJ-CLUSTER-A100",
                         "tax_nexus":"US-OR","tax_code":"INFRA-COMPUTE","tax_rate":0.0,"vat_exempt":true,
                         "vendor_meta":{"ein_tin":"XX-XXX4190","stripe_charge_id":"inv_gcp_sep26_0991","country_iso":"USA"},
                         "audit_trail":{"approved_by":"sarah.lin@modernledger.com","ip_address":"192.168.1.104","risk_score":0.01},
                         "ai_copilot":{"confidence":0.992,"suggested_category":"Cost of Goods Sold (COGS)","anomaly_detected":false},
                         "custom_tags":["cogs","gcp_billing","ai_cluster"]}"""),
                entry("JE-2026-0842", "2026-09-18 14:30:10", "2010-00",
                        "Accounts Payable (Trade Vendors)", "LIABILITIES",
                        "Accrued Cloud Computing Payable to Google Cloud", "CREDIT", "14280.50", "CLEARED",
                        null, null, """
                        {"department":"Engineering & Infrastructure","cost_center":"CC-ENG-INFRA","project_id":"PRJ-CLUSTER-A100",
                         "audit_trail":{"approved_by":"sarah.lin@modernledger.com"}}"""),
                entry("JE-2026-0843", "2026-09-17 11:22:05", "6250-00",
                        "Legal & Regulatory Compliance Expenses", "EXPENSE",
                        "Q3 SOC-2 Type II Audit & International Counsel Retainer", "DEBIT", "8500.00", "PENDING",
                        null, null, """
                        {"department":"Legal & Risk","cost_center":"CC-LEGAL-01","project_id":"PRJ-SOC2-AUDIT",
                         "tax_nexus":"US-DE","tax_code":"PROF-LEGAL-SVC",
                         "audit_trail":{"approved_by":"marcus.vance@modernledger.com","risk_score":0.05},
                         "ai_copilot":{"confidence":0.941,"suggested_category":"General & Administrative (G&A)","anomaly_detected":false},
                         "custom_tags":["compliance","soc2","audit_fee"],
                         "line_items":[
                           {"description":"SOC-2 Type II Milestone 2 Attestation Work","quantity":1,"unit_price":6000.00,"total":6000.00},
                           {"description":"EU GDPR & Cross-Border Data Transfer Opinion","quantity":1,"unit_price":2500.00,"total":2500.00}]}"""),
                entry("JE-2026-0843", "2026-09-17 11:22:05", "1010-00",
                        "Operating Cash Account (Silicon Valley Bank)", "ASSETS",
                        "Wire Transfer Outflow - Wilson Sonsini Goodrich", "CREDIT", "8500.00", "PENDING",
                        null, null, """
                        {"department":"Legal & Risk","cost_center":"CC-LEGAL-01","project_id":"PRJ-SOC2-AUDIT",
                         "audit_trail":{"approved_by":"marcus.vance@modernledger.com"},
                         "custom_tags":["wire_outflow"]}"""),
                entry("JE-2026-0844", "2026-09-16 16:45:00", "1020-00",
                        "Payroll Reserve Clearing Account", "ASSETS",
                        "Bi-weekly Direct Deposit Payroll Batch 2026-18", "DEBIT", "62450.00", "CLEARED",
                        null, null, """
                        {"department":"Human Resources & People Ops","cost_center":"CC-GLOBAL-PAYROLL","project_id":"PRJ-PAYROLL-Q3",
                         "tax_nexus":"US-FED",
                         "audit_trail":{"approved_by":"cfo_signature_token_09","risk_score":0.001},
                         "ai_copilot":{"confidence":0.999,"suggested_category":"Payroll & Benefits Clearing","anomaly_detected":false},
                         "custom_tags":["gusto_sync","w2_salary","payroll_clearing"]}"""),
                entry("JE-2026-0844", "2026-09-16 16:45:00", "1010-00",
                        "Operating Cash Account (Silicon Valley Bank)", "ASSETS",
                        "ACH Outflow: Payroll Sweep Funding", "CREDIT", "62450.00", "CLEARED",
                        null, null, """
                        {"department":"Finance & Treasury","cost_center":"CC-TREASURY",
                         "audit_trail":{"approved_by":"cfo_signature_token_09"}}""")
        );
        ledgerRepository.saveAll(entries);
    }

    private void seedBankFeed() {
        List<BankFeedTransaction> feed = List.of(
                feedItem("SVB-FEED-9982", "2026-09-19",
                        "STRIPE PAYMENTS TRANSFER PPD ID: 9912093240", "Stripe, Inc.",
                        "18450.00", "UNMATCHED", null, "0.984", "Direct Subscription Revenue",
                        """
                        {"department":"Revenue & Growth",
                         "vendor_meta":{"stripe_charge_id":"ch_3M4o9qLkd831Xy001"},
                         "ai_copilot":{"confidence":0.984,"suggested_category":"Earned SaaS Revenue","reconciliation_matched_with":"JE-2026-0841"}}"""),
                feedItem("SVB-FEED-9983", "2026-09-18",
                        "GOOGLE CLOUD EMEA / US MOUNTAIN VIEW CA DEBIT", "Google Cloud Platform",
                        "-14280.50", "UNMATCHED", null, "0.992", "Cloud Infrastructure & GPU Compute",
                        """
                        {"department":"Engineering","cost_center":"CC-ENG-INFRA",
                         "ai_copilot":{"confidence":0.992,"suggested_category":"Infrastructure Expenses","reconciliation_matched_with":"JE-2026-0842"}}"""),
                feedItem("SVB-FEED-9984", "2026-09-17",
                        "WSGR LLP CLIENT TRUST WIRE TRANSFER OUT", "Wilson Sonsini Goodrich & Rosati",
                        "-8500.00", "UNMATCHED", null, "0.941", "Legal & Regulatory Retainer",
                        """
                        {"department":"Legal",
                         "ai_copilot":{"confidence":0.941,"suggested_category":"Legal Expenses","reconciliation_matched_with":"JE-2026-0843"}}"""),
                feedItem("SVB-FEED-9979", "2026-09-15",
                        "AMAZON WEB SERVICES AWS.AMAZON.COM WA", "Amazon Web Services",
                        "-3420.00", "MATCHED", uuid("entry-003"), "0.885", "Infrastructure Backup & Storage",
                        """
                        {"department":"Engineering"}""")
        );
        bankFeedRepository.saveAll(feed);
    }

    private void seedInvoices() {
        Invoice inv1 = new Invoice();
        inv1.setInvoiceNumber("INV-2026-042");
        inv1.setClientId(uuid("client-1"));
        inv1.setClientName("Apex Horizon Capital");
        inv1.setClientEmail("finance@apexhorizon.com");
        inv1.setIssueDate(LocalDate.parse("2026-09-12"));
        inv1.setDueDate(LocalDate.parse("2026-09-26"));
        inv1.setSubtotal(new BigDecimal("24000.00"));
        inv1.setTaxTotal(new BigDecimal("1980.00"));
        inv1.setTotalAmount(new BigDecimal("25980.00"));
        inv1.setCurrency("USD");
        inv1.setStatus(Invoice.InvoiceStatus.PENDING);
        inv1.setItems(List.of(
                new Invoice.InvoiceItem("item-1", "Enterprise Modern Ledger Copilot Platform (Q3 License)",
                        BigDecimal.ONE, new BigDecimal("20000.00"), new BigDecimal("0.0825"), new BigDecimal("20000.00")),
                new Invoice.InvoiceItem("item-2", "Custom ERP Data Warehouse Connector Setup",
                        BigDecimal.ONE, new BigDecimal("4000.00"), new BigDecimal("0.0825"), new BigDecimal("4000.00"))
        ));
        inv1.setPayload(json("""
            {"payment_terms_days":14,"client_tax_id":"US-EIN-94-1182903",
             "billing_address":{"street":"555 California St, Suite 3200","city":"San Francisco","state":"CA","zip":"94104","country":"United States"},
             "ai_risk_score":0.04,"stripe_invoice_id":"in_1Nt83jLkd901X1",
             "custom_notes":"Includes dedicated Slack enterprise channel support & 99.99% uptime SLA."}"""));

        Invoice inv2 = new Invoice();
        inv2.setInvoiceNumber("INV-2026-041");
        inv2.setClientId(uuid("client-2"));
        inv2.setClientName("CloudScale Technologies Corp");
        inv2.setClientEmail("billing@cloudscale.io");
        inv2.setIssueDate(LocalDate.parse("2026-08-28"));
        inv2.setDueDate(LocalDate.parse("2026-09-11"));
        inv2.setSubtotal(new BigDecimal("38500.00"));
        inv2.setTaxTotal(BigDecimal.ZERO);
        inv2.setTotalAmount(new BigDecimal("38500.00"));
        inv2.setCurrency("USD");
        inv2.setStatus(Invoice.InvoiceStatus.PAID);
        inv2.setItems(List.of(
                new Invoice.InvoiceItem("item-3", "High-Throughput Genomic Accounting Integration Module",
                        BigDecimal.ONE, new BigDecimal("38500.00"), BigDecimal.ZERO, new BigDecimal("38500.00"))
        ));
        inv2.setPayload(json("""
            {"payment_terms_days":14,"client_tax_id":"CHE-119.294.901-TVA",
             "billing_address":{"street":"Aeschenvorstadt 48","city":"Basel","state":"BS","zip":"4051","country":"Switzerland"},
             "ai_risk_score":0.01,
             "custom_notes":"Reverse charge mechanism applied under Swiss VAT law."}"""));

        Invoice inv3 = new Invoice();
        inv3.setInvoiceNumber("INV-2026-039");
        inv3.setClientId(uuid("client-3"));
        inv3.setClientName("Hyperion Robotics K.K.");
        inv3.setClientEmail("accounting@hyperion-bot.jp");
        inv3.setIssueDate(LocalDate.parse("2026-08-15"));
        inv3.setDueDate(LocalDate.parse("2026-08-31"));
        inv3.setSubtotal(new BigDecimal("12500.00"));
        inv3.setTaxTotal(new BigDecimal("1250.00"));
        inv3.setTotalAmount(new BigDecimal("13750.00"));
        inv3.setCurrency("USD");
        inv3.setStatus(Invoice.InvoiceStatus.OVERDUE);
        inv3.setItems(List.of(
                new Invoice.InvoiceItem("item-4", "Factory Floor IoT Ledger Sensor Ingestion Node (x5)",
                        new BigDecimal("5"), new BigDecimal("2500.00"), new BigDecimal("0.10"), new BigDecimal("12500.00"))
        ));
        inv3.setPayload(json("""
            {"payment_terms_days":15,"client_tax_id":"JP-T1010001099234",
             "billing_address":{"street":"Roppongi Hills Mori Tower 24F","city":"Minato-ku","state":"Tokyo","zip":"106-6124","country":"Japan"},
             "ai_risk_score":0.38,
             "custom_notes":"Second automated payment reminder sent on Sep 05. Client AR team notified."}"""));

        invoiceRepository.saveAll(List.of(inv1, inv2, inv3));
    }

    private void seedInsights() {
        AiInsight i1 = new AiInsight();
        i1.setType(AiInsight.InsightType.RECONCILIATION);
        i1.setTitle("High Confidence Bank Statement Match Available");
        i1.setDescription("3 unlinked bank transactions total $41,230.50 match existing journal entries with 98.4%+ semantic confidence.");
        i1.setImpactAmount(new BigDecimal("41230.50"));
        i1.setConfidence(new BigDecimal("0.984"));
        i1.setActionLabel("Batch Reconcile (3 items)");

        AiInsight i2 = new AiInsight();
        i2.setType(AiInsight.InsightType.TAX_OPTIMIZATION);
        i2.setTitle("R&D Tax Credit Qualifying Compute Identified");
        i2.setDescription("Google Cloud Platform GPU cluster charges ($14,280.50) marked under PRJ-CLUSTER-A100 qualify for IRC § 41 R&D tax credit deduction.");
        i2.setImpactAmount(new BigDecimal("2856.10"));
        i2.setConfidence(new BigDecimal("0.965"));
        i2.setActionLabel("Tag for §41 Credit");

        AiInsight i3 = new AiInsight();
        i3.setType(AiInsight.InsightType.ANOMALY);
        i3.setTitle("Duplicate SaaS Billing Safeguard Cleared");
        i3.setDescription("Scanned 142 supplier invoices; zero duplicate charges or unrecognized recurring billing traps detected across the last 30 days.");
        i3.setConfidence(new BigDecimal("0.999"));
        i3.setActionLabel("Audit Passed");

        aiInsightRepository.saveAll(List.of(i1, i2, i3));
    }

    private void seedAlertRules() {
        AlertRule a1 = new AlertRule();
        a1.setTitle("Ledger Discrepancy Threshold Guard");
        a1.setMetric(AlertRule.AlertMetric.DISCREPANCY_THRESHOLD);
        a1.setThresholdValue(new BigDecimal("50.00"));
        a1.setUnit("USD");
        a1.setEnabled(true);
        a1.setSeverity(AlertRule.AlertSeverity.HIGH);
        a1.setNotificationChannels(List.of(AlertRule.NotificationChannel.EMAIL,
                AlertRule.NotificationChannel.SLACK, AlertRule.NotificationChannel.IN_APP));
        a1.setLastTriggered(Instant.parse("2026-09-18T14:22:00Z"));

        AlertRule a2 = new AlertRule();
        a2.setTitle("AI Anomaly Confidence Ceiling");
        a2.setMetric(AlertRule.AlertMetric.ANOMALY_CONFIDENCE);
        a2.setThresholdValue(new BigDecimal("0.85"));
        a2.setUnit("Score (0-1)");
        a2.setEnabled(true);
        a2.setSeverity(AlertRule.AlertSeverity.MEDIUM);
        a2.setNotificationChannels(List.of(AlertRule.NotificationChannel.IN_APP,
                AlertRule.NotificationChannel.SLACK));
        a2.setLastTriggered(Instant.parse("2026-09-19T04:10:00Z"));

        AlertRule a3 = new AlertRule();
        a3.setTitle("Invoice Delinquency Overdue Window");
        a3.setMetric(AlertRule.AlertMetric.OVERDUE_DAYS);
        a3.setThresholdValue(new BigDecimal("14"));
        a3.setUnit("Days");
        a3.setEnabled(true);
        a3.setSeverity(AlertRule.AlertSeverity.HIGH);
        a3.setNotificationChannels(List.of(AlertRule.NotificationChannel.EMAIL,
                AlertRule.NotificationChannel.IN_APP));
        a3.setLastTriggered(Instant.parse("2026-09-17T09:00:00Z"));

        AlertRule a4 = new AlertRule();
        a4.setTitle("Working Waiting List Queue Capacity SLA");
        a4.setMetric(AlertRule.AlertMetric.WAITING_LIST_QUEUE);
        a4.setThresholdValue(new BigDecimal("5"));
        a4.setUnit("Pending Onboarding");
        a4.setEnabled(true);
        a4.setSeverity(AlertRule.AlertSeverity.HIGH);
        a4.setNotificationChannels(List.of(AlertRule.NotificationChannel.SLACK,
                AlertRule.NotificationChannel.EMAIL, AlertRule.NotificationChannel.SMS));
        a4.setLastTriggered(Instant.parse("2026-09-19T11:30:00Z"));

        alertRuleRepository.saveAll(List.of(a1, a2, a3, a4));
    }

    private void seedWaitingList() {
        WaitingListItem w1 = new WaitingListItem();
        w1.setClientName("Nexis BioSystems LLC");
        w1.setContactEmail("founders@nexisbio.com");
        w1.setEntityType("Delaware C-Corp / Biotech");
        w1.setRequestedAllocation(new BigDecimal("3500000"));
        w1.setPriority(WaitingListItem.WaitingPriority.URGENT);
        w1.setStatus(WaitingListItem.WaitingStatus.PENDING_REVIEW);
        w1.setSubmittedAt(parse("2026-09-19 08:30:00"));
        w1.setNotes("Series A lead investor requested priority onboarding for institutional treasury management.");

        WaitingListItem w2 = new WaitingListItem();
        w2.setClientName("Solaria Clean Energy Fund");
        w2.setContactEmail("treasury@solariafund.eu");
        w2.setEntityType("Luxembourg SICAV / ESG Fund");
        w2.setRequestedAllocation(new BigDecimal("15000000"));
        w2.setPriority(WaitingListItem.WaitingPriority.HIGH);
        w2.setStatus(WaitingListItem.WaitingStatus.PENDING_REVIEW);
        w2.setSubmittedAt(parse("2026-09-18 17:15:00"));
        w2.setNotes("Awaiting German regulatory certificate translation and proof of funds verification.");

        WaitingListItem w3 = new WaitingListItem();
        w3.setClientName("Kestrel Autonomous Flight Inc.");
        w3.setContactEmail("admin@kestrelauto.ai");
        w3.setEntityType("Defense & Aerospace Tech");
        w3.setRequestedAllocation(new BigDecimal("7200000"));
        w3.setPriority(WaitingListItem.WaitingPriority.NORMAL);
        w3.setStatus(WaitingListItem.WaitingStatus.APPROVED);
        w3.setSubmittedAt(parse("2026-09-17 11:00:00"));
        w3.setNotes("Compliance sign-off complete. Waiting for member portfolio allocation setup.");

        waitingListRepository.saveAll(List.of(w1, w2, w3));
    }

    private void seedPortfolio() {
        PortfolioItem p1 = new PortfolioItem();
        p1.setClientId(uuid("client-1"));
        p1.setClientName("Apex Horizon Capital");
        p1.setAssetName("US Treasury 3-Month T-Bill ETF");
        p1.setTicker("TBIL");
        p1.setAssetClass(PortfolioItem.AssetClass.TREASURY);
        p1.setAllocationAmount(new BigDecimal("18500000"));
        p1.setTargetPercentage(new BigDecimal("40.00"));
        p1.setCurrentPercentage(new BigDecimal("38.10"));
        p1.setStatus(PortfolioItem.PortfolioStatus.ACTIVE);
        p1.setLastRebalanced(LocalDate.parse("2026-09-10"));
        p1.setNotes("Yield-bearing cash management sweep account in institutional custody.");
        p1.setMetadata(json("""
            {"custodian":"State Street Bank","lockup_days":0,"auto_reinvest":true,"yield_rate":5.28}"""));

        PortfolioItem p2 = new PortfolioItem();
        p2.setClientId(uuid("client-1"));
        p2.setClientName("Apex Horizon Capital");
        p2.setAssetName("S&P 500 Equal Weight Direct Index");
        p2.setTicker("RSP");
        p2.setAssetClass(PortfolioItem.AssetClass.EQUITY);
        p2.setAllocationAmount(new BigDecimal("22000000"));
        p2.setTargetPercentage(new BigDecimal("45.00"));
        p2.setCurrentPercentage(new BigDecimal("45.40"));
        p2.setStatus(PortfolioItem.PortfolioStatus.ACTIVE);
        p2.setLastRebalanced(LocalDate.parse("2026-09-12"));
        p2.setNotes("Core institutional equity growth sleeve with direct tax-loss harvesting.");
        p2.setMetadata(json("""
            {"dividend_policy":"REINVEST","tax_loss_harvesting":true,"beta":0.94}"""));

        PortfolioItem p3 = new PortfolioItem();
        p3.setClientId(uuid("client-1"));
        p3.setClientName("Apex Horizon Capital");
        p3.setAssetName("Institutional Liquid Cash Reserves");
        p3.setTicker("USD-CASH");
        p3.setAssetClass(PortfolioItem.AssetClass.CASH_EQUIVALENT);
        p3.setAllocationAmount(new BigDecimal("8000000"));
        p3.setTargetPercentage(new BigDecimal("15.00"));
        p3.setCurrentPercentage(new BigDecimal("16.50"));
        p3.setStatus(PortfolioItem.PortfolioStatus.ACTIVE);
        p3.setLastRebalanced(LocalDate.parse("2026-09-15"));
        p3.setNotes("SVB Operating clearing and immediate liquidity pool.");
        p3.setMetadata(json("""
            {"insured_sweep":true,"daily_liquidity":true}"""));

        PortfolioItem p4 = new PortfolioItem();
        p4.setClientId(uuid("client-2"));
        p4.setClientName("CloudScale Technologies Corp");
        p4.setAssetName("Ultra-Short Term Investment Grade Corporate Bonds");
        p4.setTicker("ICSH");
        p4.setAssetClass(PortfolioItem.AssetClass.FIXED_INCOME);
        p4.setAllocationAmount(new BigDecimal("7500000"));
        p4.setTargetPercentage(new BigDecimal("60.00"));
        p4.setCurrentPercentage(new BigDecimal("61.50"));
        p4.setStatus(PortfolioItem.PortfolioStatus.ACTIVE);
        p4.setLastRebalanced(LocalDate.parse("2026-09-01"));
        p4.setNotes("Runway preservation conservative tier with low volatility duration.");
        p4.setMetadata(json("""
            {"target_yield":5.15,"duration_months":4.2}"""));

        PortfolioItem p5 = new PortfolioItem();
        p5.setClientId(uuid("client-2"));
        p5.setClientName("CloudScale Technologies Corp");
        p5.setAssetName("Semiconductor & AI Foundry Benchmark");
        p5.setTicker("SMH");
        p5.setAssetClass(PortfolioItem.AssetClass.EQUITY);
        p5.setAllocationAmount(new BigDecimal("4700000"));
        p5.setTargetPercentage(new BigDecimal("40.00"));
        p5.setCurrentPercentage(new BigDecimal("38.50"));
        p5.setStatus(PortfolioItem.PortfolioStatus.PENDING_REBALANCE);
        p5.setLastRebalanced(LocalDate.parse("2026-08-15"));
        p5.setNotes("Strategic ecosystem operational hedge.");
        p5.setMetadata(json("""
            {"rebalance_frequency":"MONTHLY"}"""));

        portfolioItemRepository.saveAll(List.of(p1, p2, p3, p4, p5));
    }

    // ----- helpers -----

    private LedgerEntry entry(String entryNumber, String timestamp, String accountNumber,
                              String accountName, String category, String description,
                              String entryType, String amount, String status,
                              UUID clientId, String clientName, String metadataJson) {
        LedgerEntry e = new LedgerEntry();
        e.setEntryNumber(entryNumber);
        e.setTimestamp(parse(timestamp));
        e.setAccountNumber(accountNumber);
        e.setAccountName(accountName);
        e.setAccountCategory(LedgerEntry.AccountCategory.valueOf(category));
        e.setDescription(description);
        e.setEntryType(LedgerEntry.EntryType.valueOf(entryType));
        e.setAmount(new BigDecimal(amount));
        e.setCurrency("USD");
        e.setStatus(LedgerEntry.TransactionStatus.valueOf(status));
        e.setClientId(clientId);
        e.setClientName(clientName);
        e.setMetadata(json(metadataJson));
        return e;
    }

    private BankFeedTransaction feedItem(String feedId, String postedDate, String description,
                                         String vendor, String amount, String status,
                                         UUID matchedLedgerId, String confidence, String category,
                                         String metadataJson) {
        BankFeedTransaction f = new BankFeedTransaction();
        f.setFeedId(feedId);
        f.setPostedDate(LocalDate.parse(postedDate));
        f.setDescription(description);
        f.setVendor(vendor);
        f.setAmount(new BigDecimal(amount));
        f.setCurrency("USD");
        f.setType(new BigDecimal(amount).signum() >= 0
                ? BankFeedTransaction.FeedType.CREDIT : BankFeedTransaction.FeedType.DEBIT);
        f.setStatus(BankFeedTransaction.FeedStatus.valueOf(status));
        f.setMatchedLedgerId(matchedLedgerId);
        f.setAiConfidenceScore(new BigDecimal(confidence));
        f.setAiSuggestedCategory(category);
        f.setMetadata(json(metadataJson));
        return f;
    }

    private MemberProfile member(String seed, String name, String email, String roleTitle,
                                 MemberProfile.MemberStatus status, int assignedCount,
                                 MemberProfile.MemberRights rights) {
        MemberProfile m = new MemberProfile();
        m.setName(name);
        m.setEmail(email);
        m.setRoleTitle(roleTitle);
        m.setStatus(status);
        m.setAssignedClientsCount(assignedCount);
        m.setRights(rights);
        return m;
    }

    private ClientProfile client(String seed, String name, String email, ClientProfile.ClientStatus status,
                                 MemberProfile assignedMember, String tier, String aum,
                                 boolean kyc, String joined) {
        ClientProfile c = new ClientProfile();
        c.setName(name);
        c.setContactEmail(email);
        c.setStatus(status);
        if (assignedMember != null) {
            c.setAssignedMemberId(assignedMember.getId());
            c.setAssignedMemberName(assignedMember.getName());
        }
        c.setTier(ClientProfile.ClientTier.valueOf(tier));
        c.setTotalAum(new BigDecimal(aum));
        c.setKycVerified(kyc);
        c.setJoinedDate(LocalDate.parse(joined));
        return c;
    }

    private void setAll(MemberProfile.MemberRights rights, boolean value) {
        for (java.lang.reflect.Field field : MemberProfile.MemberRights.class.getDeclaredFields()) {
            if (field.getType() == boolean.class) {
                field.setAccessible(true);
                try {
                    field.setBoolean(rights, value);
                } catch (IllegalAccessException ignored) {
                }
            }
        }
    }

    private MemberProfile.MemberRights rights(String... granted) {
        MemberProfile.MemberRights rights = new MemberProfile.MemberRights();
        var grantedSet = java.util.Set.of(granted);
        for (java.lang.reflect.Field field : MemberProfile.MemberRights.class.getDeclaredFields()) {
            if (field.getType() == boolean.class && grantedSet.contains(field.getName())) {
                field.setAccessible(true);
                try {
                    field.setBoolean(rights, true);
                } catch (IllegalAccessException ignored) {
                }
            }
        }
        return rights;
    }

    private Map<String, Object> json(String raw) {
        try {
            return JSON_MAPPER.readValue(raw, JSON_MAP);
        } catch (Exception e) {
            throw new IllegalStateException("Invalid seed JSON: " + e.getMessage(), e);
        }
    }

    private Instant parse(String value) {
        return LocalDateTime.parse(value, TS).toInstant(ZoneOffset.UTC);
    }

    /** Deterministic UUIDs keep seed cross-references stable across restarts. */
    private UUID uuid(String seed) {
        return UUID.nameUUIDFromBytes(("modern-ledger/" + seed).getBytes());
    }
}
