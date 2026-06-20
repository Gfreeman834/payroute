# PayRoute Agent Marketplace - Implementation Spec

Bu dosya, PayRoute'a EigenCloud AgentKit ekosisteminden 9 agent'ı entegre eden "Agent Marketplace" feature'ının teknik şartnamesidir. Hedef: end-user cüzdan bağladıktan sonra bu agent'lara tekli veya toplu ödeme yaparak gerçek iş sonuçları almasıdır.

## 1. Bağlam ve Kısıtlar

### Proje durumu
- Next.js 15 + wagmi v2 + RainbowKit + Safe SDK hazır
- `app/api/x402/require` ve `app/api/x402/facilitate` endpoint'leri çalışıyor
- PaymentRouter.sol, CorporateAgent.sol, CorporateVault.sol yazılmış ama **HENÜZ DEPLOY EDİLMEMİŞ**
- `.env.example`'da tüm contract adresleri `0x...` placeholder
- Dashboard'da MOCK_STATS var, gerçek on-chain veri yok
- `/facilitate` endpoint Coinbase facilitator çağrısı başarısız olursa `Math.random()` tx hash döndürüyor

### Ekosistem gerçeği (araştırma sonucu)
- 9 agent'ın **hiçbirinin** stabil, dokümante edilmiş public REST API'si yok
- Agent'lar EigenCompute TEE içinde çalışıyor, dışarıya çağrı arayüzü kendi custom UI'larından ibaret
- EigenCloud developer portal (`developers.eigencloud.xyz`, `console.eigencloud.xyz`) SDK odaklı
- "Hibrit" yaklaşımın gerçek anlamı: **UI/UX gerçek hisseder, backend proxy + deterministic simulation**
- Bir agent gerçekten çağrılabiliyorsa (Sovra web UI, TaxAI demo), bu `lib/agents/providers/` altında gerçek HTTP çağrısı olur
- Diğerleri deterministic mock output üretir - ama mock olduğu UI'da **gizlenmez**, şeffaflık ile gösterilir ("demo output" rozeti)

### Hackathon kısıtı (ETHGlobal Lisbon, 23-24 Temmuz)
- Jüri 3 dakikalık demo'da en az bir **Base Sepolia explorer'da görünebilir** gerçek transaction görmek zorunda
- Mock tx hash'ler kabul edilmez - explorer'a tıklayınca "tx not found" = discredit
- End-to-end happy path gerçek çalışmalı: wallet connect -> agent seç -> ödeme imzala -> on-chain tx -> sonuç

---

## 2. Hedeflenen Son Durum

Kullanıcı şu akışı yaşar:

1. Landing page'de RainbowKit ile cüzdan bağlar (EOA veya Safe)
2. `/agents` sayfasına gider - 9 agent'ın kartları görünür (ecosystem, status badge, price)
3. Üç mod arasında seçim yapar:
   - **Single**: Tek agent, tek task, tek ödeme (MVP öncelik 1)
   - **Batch**: N agent seçer, hepsine paralel task başlatılır, tek toplu ödeme (MVP öncelik 2)
   - **Pipeline**: Agent A çıktısı agent B input'u olur, sıralı akış (MVP öncelik 3 - opsiyonel)
4. Ödemeyi EIP-3009 imzasıyla onaylar - gas ödemez
5. Base Sepolia'da **gerçek USDC transferi** gerçekleşir (mock değil)
6. Agent'ın çıktısı UI'da render edilir (gerçek API varsa gerçek response, yoksa deterministic simulation)
7. Dashboard'da bu işlem on-chain event log'dan okunarak gösterilir (MOCK_STATS ölür)

---

## 3. Dosya Yapısı Değişiklikleri

### Yeni dosyalar

```
app/
  agents/
    page.tsx                          # Agent marketplace ana sayfa
    [agentId]/
      page.tsx                        # Tek agent detay + tek task formu
    batch/
      page.tsx                        # Çoklu seçim + toplu ödeme
  api/
    agents/
      list/route.ts                   # GET - 9 agent'ın metadata
      [agentId]/
        invoke/route.ts               # POST - agent çağrısı (proxy + sim)
        status/[taskId]/route.ts      # GET - task durumu polling
    batch/
      execute/route.ts                # POST - N agent paralel tetikle

components/
  agents/
    AgentCard.tsx                     # Marketplace kart
    AgentGrid.tsx                     # Kartları filtreleyip listeleyen grid
    AgentStatusBadge.tsx              # Live / Demo / Mock badge
    TaskInputForm.tsx                 # Agent-specific input (dynamic schema)
    TaskResultPanel.tsx               # Çıktıyı render eden panel
    BatchSelector.tsx                 # Checkbox grid + toplu seç
    BatchSummary.tsx                  # Seçilenlerin toplam fiyat + özeti
    PipelineBuilder.tsx               # (Opsiyonel) drag-drop zincir

lib/
  agents/
    registry.ts                       # 9 agent'ın tek source of truth
    types.ts                          # AgentDefinition, TaskInput, TaskResult
    dispatcher.ts                     # Merkezi invoke router
    providers/
      sovra.ts                        # Real HTTP (varsa) or deterministic sim
      moltcourt.ts
      moltNegotiation.ts
      sovereignJournalist.ts
      swarmMind.ts
      moltCombat.ts
      grokkit.ts
      alfred.ts
      taxAI.ts
    simulate.ts                       # Deterministic output generator
```

### Değiştirilecek dosyalar

- `app/dashboard-client.tsx` - MOCK_STATS'ı sil, `lib/onchain/events.ts`'den okuyan hook ile değiştir
- `app/api/x402/facilitate/route.ts` - Coinbase fallback mock yerine **real testnet broadcaster** (aşağıda detay)
- `components/Navbar.tsx` - "/agents" linki ekle
- `.env.example` - Agent API key slot'ları ekle

### Yeni altyapı dosyaları

```
lib/
  onchain/
    events.ts                         # PaymentRouter event okuma
    deployment.ts                     # Network bazlı contract address resolver
```

---

## 4. Agent Registry - Tek Source of Truth

`lib/agents/registry.ts` dosyası bu yapıda olmalı. 9 agent'ın **tamamı** burada tanımlı, her birinin `integrationMode` alanı var:

```typescript
export type IntegrationMode =
  | 'live'       // Gerçek HTTP endpoint var, proxy çağrılıyor
  | 'demo-real'  // Public web UI var, iframe veya link-out
  | 'simulated'; // TEE'de çalıştığı için public API yok - deterministic sim

export type AgentEcosystem = 'eigen-demo' | 'community-demo';

export interface AgentDefinition {
  id: string;
  name: string;
  tagline: string;
  description: string;
  ecosystem: AgentEcosystem;
  integrationMode: IntegrationMode;
  category: 'media' | 'legal' | 'negotiation' | 'journalism' | 'research' |
            'gaming' | 'problem-solving' | 'assistant' | 'finance';
  pricing: {
    basePriceUSDC: number;      // 6 decimals - 500000 = 0.5 USDC
    unit: 'per-task' | 'per-minute' | 'per-token';
  };
  inputSchema: {                 // Zod schema benzeri
    fields: Array<{
      key: string;
      label: string;
      type: 'text' | 'textarea' | 'number' | 'file' | 'select';
      required: boolean;
      options?: string[];
      maxLength?: number;
    }>;
  };
  outputType: 'text' | 'image' | 'json' | 'report' | 'transcript';
  providerModule: string;        // './providers/sovra' gibi
  estimatedDurationSec: number;
  links: {
    demo?: string;
    docs?: string;
  };
}

export const AGENTS: AgentDefinition[] = [
  // 9 agent tam tanımlı - Sovra ile TaxAI 'eigen-demo', diğer 7'si 'community-demo'
  // Örnek bir giriş:
  {
    id: 'sovra',
    name: 'Sovra',
    tagline: 'Sovereign AI cartoonist',
    description: 'AI cartoonist that critiques big tech closed innovation. Generates original editorial cartoons with caption and publishes to own treasury.',
    ecosystem: 'eigen-demo',
    integrationMode: 'simulated',  // Public web UI var ama programmatic API yok
    category: 'media',
    pricing: { basePriceUSDC: 2_000_000, unit: 'per-task' }, // 2 USDC
    inputSchema: {
      fields: [
        { key: 'topic', label: 'Cartoon topic', type: 'text', required: true, maxLength: 200 },
        { key: 'tone', label: 'Tone', type: 'select', required: true,
          options: ['satirical', 'critical', 'playful', 'dark'] },
      ],
    },
    outputType: 'image',
    providerModule: './providers/sovra',
    estimatedDurationSec: 45,
    links: { demo: 'https://sovra.eigencloud.xyz' },
  },
  // ... diğer 8 tanesi benzer yapıda
];
```

**Kritik kural**: Bu dosyaya hardcoded agent verisi koyulmayacak hiçbir başka yerde. Component'ler, API route'lar, her yer `AGENTS` export'undan okuyacak.

---

## 5. Provider Pattern - Hibrit Backend

Her agent için `lib/agents/providers/<agentId>.ts` dosyası. Ortak interface:

```typescript
export interface AgentProvider {
  invoke(input: Record<string, unknown>, context: InvokeContext): Promise<AgentResult>;
}

export interface InvokeContext {
  taskId: string;
  payerAddress: string;
  txHash: string;          // Ödemenin on-chain tx hash'i - çıktıya iliştirilir
}

export interface AgentResult {
  status: 'success' | 'partial' | 'failed';
  output: unknown;          // outputType'a göre shape
  metadata: {
    mode: IntegrationMode;
    executionTimeMs: number;
    attestation?: string;   // Varsa TEE attestation hash
  };
}
```

### Provider davranış kuralları

**'live' agent'lar** (gerçek API endpoint varsa):
- Ortam değişkeninden URL + API key oku
- HTTP POST ile çağır, response'u `AgentResult`'a map et
- Hata durumunda: 5xx veya timeout -> `status: 'failed'` döndür, simülasyona fallback **yapma** (şeffaflık)
- Rate limit: her provider içinde simple in-memory token bucket

**'demo-real' agent'lar** (web UI var ama programmatic yok):
- UI'dan iframe veya deep-link açılır - backend çağrısı yok
- Provider `invoke()` çağrılmaz, UI direkt link-out yapar

**'simulated' agent'lar** (TEE içinde, dışa açık API yok):
- `lib/agents/simulate.ts` deterministic output üretir
- Input hash'ine göre sabit seed - aynı input her zaman aynı output
- Output gerçekçi: örn Sovra için placeholder image URL + caption, MoltCourt için 3-round debate transcript
- Metadata'da `mode: 'simulated'` açıkça belirtilir - UI bunu "Demo output" rozetiyle gösterir
- Asla "bu gerçek çıktı" iddiası yapılmaz

### Deterministic simulation strateji

Her agent için elle yazılmış 3-5 template output var. Input hash'i template'i seçer, input değerleri placeholder'lara doldurulur. Sonuç: aynı input daima aynı output, ama 9 agent x 5 template = 45 farklı gerçekçi çıktı var.

Template'ler `lib/agents/providers/<agentId>.ts` içinde kendi dosyasında. Kodu karıştırma, her agent kendi template'ini tutar.

---

## 6. Ödeme Akışı - Gerçek On-Chain

### Single mode

1. User agent seçer, formu doldurur
2. Frontend `/api/x402/require?agent=sovra&input=<b64>` çağırır
3. Endpoint 402 döner: `maxAmountRequired`, `payTo`, EIP-3009 parametreleri
4. Frontend `signTypedData` ile EIP-3009 TransferWithAuthorization imzalar
5. `/api/x402/facilitate` POST edilir
6. **KRİTİK**: Facilitate endpoint artık mock değil, gerçek broadcast:
   ```typescript
   // lib/x402-broadcaster.ts
   export async function broadcastTransferWithAuthorization(params) {
     const client = getWalletClient(baseSepolia);  // server-side wallet
     const hash = await client.writeContract({
       address: USDC_BASE_SEPOLIA,
       abi: USDC_ABI,
       functionName: 'transferWithAuthorization',
       args: [from, to, value, validAfter, validBefore, nonce, v, r, s],
     });
     return hash;  // REAL tx hash
   }
   ```
7. Frontend gerçek tx hash'i alır, `waitForTransactionReceipt` ile bekler
8. Tx confirm olunca `/api/agents/[agentId]/invoke` POST'lanır (txHash içinde)
9. Provider invoke() çalışır, result frontend'e döner, UI render

### Batch mode

Tek EIP-3009 imzası ile çoklu transfer mümkün değil standart olarak. İki çözüm:

**Çözüm A (tavsiye edilen)**: Her agent için ayrı EIP-3009 imzası, frontend sırayla imzalatır, hepsi aynı anda facilitate edilir. UX: tek "Pay all" butonu, altında N imza prompt'u çıkar.

**Çözüm B (daha temiz ama kontrat gerekli)**: PaymentRouter.sol'e `batchRoute(Transfer[] memory)` fonksiyonu eklenir - tek tx ile N transfer. Ama bu deploy + audit eder, hackathon için çok pahalı.

**Karar**: Çözüm A ile başla. Tek kontrat deploy varsa daha sonra B'ye upgrade.

### Pipeline mode (opsiyonel, öncelik 3)

Agent A çıktısı agent B input'u. Tek ödeme N-ödeme. Sıralı execute:
1. Pay A -> run A -> get output_A
2. Pay B (input = output_A) -> run B -> get output_B
3. ...

Herhangi bir adımda hata olursa kalan ödemeler iade edilemez (on-chain gerçek para) - kullanıcı uyarısı UI'da açık.

---

## 7. Kontrat Deploy - Zorunlu İlk Adım

**Bu feature'a başlamadan önce** `contracts/script/Deploy.s.sol` Base Sepolia'ya çalıştırılmalı:

```bash
cd contracts
forge script script/Deploy.s.sol \
  --rpc-url $RPC_BASE_SEPOLIA \
  --private-key $PRIVATE_KEY \
  --broadcast \
  --verify \
  --etherscan-api-key $BASESCAN_KEY
```

Deploy sonrası dönecek 3 adres `.env.local`'e yazılır:
- `NEXT_PUBLIC_AGENT_REGISTRY_84532`
- `NEXT_PUBLIC_PAYMENT_ROUTER_84532`
- `NEXT_PUBLIC_CORPORATE_VAULT_84532`

Faucet'ten USDC Sepolia alınır, deploy eden wallet'a gönderilir. Her demo denemesinde gerçek USDC harcanır (testnet'te ücretsiz ama elde tutma lazım).

---

## 8. Dashboard - Mock Kaldırılıyor

`app/dashboard-client.tsx` içinde `MOCK_STATS` tamamen siliniyor. Yerine:

```typescript
// lib/onchain/events.ts
export async function getPaymentStats(address: Address) {
  const logs = await publicClient.getLogs({
    address: PAYMENT_ROUTER_ADDRESS,
    event: paymentRoutedEvent,
    args: { payer: address },
    fromBlock: 'earliest',
  });

  return {
    totalPaid: logs.reduce((sum, l) => sum + l.args.amount, 0n),
    paymentCount: logs.length,
    uniqueAgents: new Set(logs.map(l => l.args.agentId)).size,
    lastPayment: logs.at(-1),
  };
}
```

Dashboard bu veriyi `useQuery` ile çeker. Yeni bağlanan cüzdanda log yok -> "No payments yet, try the marketplace" boş durum ekranı.

---

## 9. UI/UX Kuralları

### Agent marketplace görünümü
- Grid layout - desktop 3 sütun, mobile 1
- Her kartta: icon, name, tagline, ecosystem badge (eigen-demo yeşil, community-demo mor), price
- Status badge sağ üstte: **Live** (yeşil nokta), **Demo** (turuncu nokta), **Simulated** (mor nokta)
- Hover'da "Try now" butonu + "Details" linki

### Şeffaflık zorunlu
- `integrationMode: 'simulated'` olan agent'ların output paneli üst kısmında:
  > "This output is a deterministic simulation. This agent runs inside an EigenCompute TEE without a public API. PayRoute simulates realistic responses for demo purposes while the payment is settled on-chain in real USDC."
- Bu banner kapatılamaz, gizlenemez - hackathon jürisi buna saygı duyar, "aldatıcı demo" şüphesini öldürür

### Batch sayfa akışı
1. Agent grid'inde checkbox'lar
2. Sağda sticky summary panel: seçilenler, toplam USDC, tahmini toplam süre
3. "Pay all and run" butonu - N tane sequential wallet prompt açar
4. Her imza sonrası progress bar ilerler
5. Tüm ödemeler facilitate olunca N agent paralel invoke edilir
6. Sonuç paneli: N tab, her agent'ın çıktısı ayrı

### Tasarım tutarlılığı
- Mevcut glassmorphism + dark theme korunur
- Renk paleti: sky-400, violet-400, emerald-400, yellow-400, red-400 (zaten tanımlı)
- Framer Motion zaten yüklü - sayfa geçişlerinde kullan
- Recharts yüklü - dashboard grafikleri için

---

## 10. Ortam Değişkenleri - Yeni Eklenecekler

`.env.example`'a ekle:

```bash
# ─── Facilitator (server-side broadcaster) ──────────────────────────────────
FACILITATOR_PRIVATE_KEY=0x...    # Sadece Base Sepolia test wallet
FACILITATOR_MIN_BALANCE_ETH=0.01  # Altına düşerse uyar

# ─── Agent integrations (live mode için) ────────────────────────────────────
SOVRA_API_URL=                    # Eğer bulunursa
SOVRA_API_KEY=
TAXAI_API_URL=
TAXAI_API_KEY=
# Diğerleri boş kalır - provider bunu görünce sim moduna düşer
```

---

## 11. Uygulama Sırası (Claude Code için)

Sırayla şu milestone'lar:

**M1 - On-chain gerçeklik** (önce bu bitmeden UI'a geçme)
1. Deploy scriptini oku, eksikse CorporateAgent + PaymentRouter + CorporateVault için tamamla
2. Base Sepolia'ya deploy et, adresleri env'e yaz
3. `lib/x402-broadcaster.ts` yaz - gerçek EIP-3009 broadcaster
4. `/api/x402/facilitate`'i broadcaster'a bağla, `Math.random()` satırlarını sil
5. Tek test tx gönder, explorer'da doğrula

**M2 - Agent registry + single mode**
6. `lib/agents/registry.ts` - 9 agent'ın tam tanımı
7. `lib/agents/types.ts` + `dispatcher.ts` + `simulate.ts`
8. 9 provider dosyası - en az Sovra ve TaxAI'da 3'er template
9. `app/agents/page.tsx` marketplace grid
10. `app/agents/[agentId]/page.tsx` single invoke flow
11. `/api/agents/[agentId]/invoke/route.ts`
12. Uçtan uca test: connect -> sovra seç -> 2 USDC öde -> cartoon simulation gör

**M3 - Dashboard gerçek veri**
13. `lib/onchain/events.ts` - PaymentRouted event reader
14. `dashboard-client.tsx`'den MOCK_STATS sil, useQuery ile bağla
15. Boş durum ekranı ekle

**M4 - Batch mode**
16. `app/agents/batch/page.tsx` - checkbox grid + summary
17. `/api/batch/execute/route.ts` - N agent paralel invoke
18. Sequential signing flow frontend'de

**M5 - (Opsiyonel) Pipeline mode**
19. `PipelineBuilder.tsx` - drag-drop zincir
20. Sequential execute with output-chaining

**M6 - Demo hazırlık**
21. `/demo` sayfası - scripted 3 dakika akış
22. README'de demo script + Loom link placeholder
23. ETHGlobal submission template

---

## 12. Test Kriterleri

Bu feature "bitti" demeden önce şu test geçmeli:

1. Temiz cüzdan bağla, `/agents` aç - 9 kart görünür, biri hariç hepsi "simulated" badge
2. Sovra seç, topic gir, 2 USDC öde - MetaMask imza prompt'u çıkar (gas sormadan)
3. Base Sepolia explorer'da tx hash bul, confirmed olmalı
4. UI'da cartoon output görünmeli + "simulated" banner
5. Dashboard'a dön - "Total Paid: 2 USDC, Payments: 1" görünmeli (MOCK_STATS değil)
6. Batch sayfaya git, 3 agent seç, "Pay all" bas - 3 ayrı imza prompt'u sırayla
7. Her 3 tx explorer'da görünmeli
8. 3 agent sonucu tab'larda render olmalı

Bu 8 madde geçmezse milestone eksiktir.

---

## 13. Yapma Listesi (Negative Space)

- Mock tx hash **üretme** - `Math.random()` kullanan her yer silinecek
- Gerçek olmayan agent API'sini "live" olarak işaretleme - entegrasyon yoksa dürüstçe "simulated"
- User'dan private key isteme - facilitator signer backend'de
- `MOCK_STATS`, `MOCK_PAYMENTS` gibi sabitler bırakma - hepsi on-chain veriden okunacak
- Solana, başka chain ekleme - Base Sepolia + Base Mainnet yeterli
- Gereksiz bağımlılık ekleme - mevcut stack (wagmi, viem, safe-sdk) ile çöz
- Mevcut glassmorphism tasarımdan sapma - tutarlılık hackathon puanı

---

## 14. Çıktı Beklentisi

Claude Code bu dosyayı okuduğunda şu sırayla hareket eder:

1. Önce M1'deki deploy scriptini kontrol edip eksikleri işaretler - ben onaylayınca deploy'a geçer
2. Her milestone sonunda özet verir: ne yapıldı, ne test edildi, ne sıradaki adım
3. Provider template'leri yazarken önce 1 örnek (Sovra) yapar, ben onaylarsam 8'i seri üretir
4. Git commit'leri milestone bazlı, her M tamamlandığında tek commit

Hackathon'a 3 ay var, bu scope makul. M1-M3 mutlaka, M4 güçlü önerilir, M5 opsiyonel.
