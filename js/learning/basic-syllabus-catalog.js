/**
 * NetMap — Silabus Praktik Dasar "Langsung Praktik" (5 Level x 2 Lab = 10 Lab)
 * Dirancang khusus untuk Mode Topologi ala Cisco Packet Tracer dengan evaluasi otomatis.
 * Skema IP konsisten:
 *   - Level 1 LAN Dasar : 192.168.1.0/24
 *   - VLAN 10 Divisi A  : 192.168.10.0/24 (GW 192.168.10.1)
 *   - VLAN 20 Divisi B  : 192.168.20.0/24 (GW 192.168.20.1)
 *   - Segmen Server     : 192.168.99.0/24 (GW 192.168.99.1)
 *   - Link Antar-Router : 10.0.0.0/30
 *   - Mini Internet ISP : 203.0.113.0/24 (Web Publik 203.0.113.10)
 */

export const BASIC_SYLLABUS_LEVELS = [
  {
    levelNumber: 1,
    id: 'level-1',
    title: 'Level 1: Koneksi Dasar & Fisik',
    subtitle: 'Pemilihan kabel Straight/Cross, menghubungkan 2 laptop, IP statis, dan Ping pertama.'
  },
  {
    levelNumber: 2,
    id: 'level-2',
    title: 'Level 2: Switching & VLAN',
    subtitle: 'Menghubungkan banyak PC ke Switch, isolasi Divisi A & B dengan VLAN, dan Trunking antar Switch.'
  },
  {
    levelNumber: 3,
    id: 'level-3',
    title: 'Level 3: Routing & Gateway',
    subtitle: 'Menghubungkan VLAN & jaringan berbeda dengan Default Gateway, Inter-VLAN Router-on-a-Stick, dan Static Routing.'
  },
  {
    levelNumber: 4,
    id: 'level-4',
    title: 'Level 4: Layanan Jaringan (Services)',
    subtitle: 'Otomatisasi IP klien via DHCP Server (DORA) serta akses domain lokal dengan DNS & Web Server.'
  },
  {
    levelNumber: 5,
    id: 'level-5',
    title: 'Level 5: Jaringan Lengkap (Mini Internet)',
    subtitle: 'Akses Internet simulasi dengan NAT Masquerade ditambah integrasi Access Point Wi-Fi WPA2.'
  }
];

export const BASIC_SYLLABUS_LABS = [
  // =========================================================================
  // LEVEL 1 — Koneksi Dasar & Fisik
  // =========================================================================
  {
    id: 'bs-1-1-cable-wiring',
    code: 'L1.1',
    track: 'basic-syllabus',
    levelNumber: 1,
    level: 'Level 1 — Koneksi Fisik',
    title: 'Lab 1.1: Pilih Kabel yang Benar (Straight vs Cross)',
    estimatedMinutes: 10,
    setupMode: 'topology-canvas',
    description: 'Pahami aturan standar IEEE 802.3: perangkat sejenis (Laptop <-> Laptop) memakai kabel UTP Crossover, sedangkan perangkat beda jenis (Laptop <-> Switch) memakai kabel UTP Straight-Through.',
    commonMistakes: 'Memakai kabel Straight untuk Laptop <-> Laptop membuat lampu link merah (Layer 1 Down).',
    starterDevices: [
      { key: 'lptA', name: 'Laptop A', type: 'laptop', category: 'endDevice', logicalPos: { x: 180, y: 170 }, ports: [{ name: 'eth0', type: 'rj45', speed: '1G' }] },
      { key: 'lptB', name: 'Laptop B', type: 'laptop', category: 'endDevice', logicalPos: { x: 460, y: 170 }, ports: [{ name: 'eth0', type: 'rj45', speed: '1G' }] },
      { key: 'lptC', name: 'Laptop C', type: 'laptop', category: 'endDevice', logicalPos: { x: 180, y: 360 }, ports: [{ name: 'eth0', type: 'rj45', speed: '1G' }] },
      { key: 'sw1', name: 'Switch Lab', type: 'managed-switch', category: 'distribution', logicalPos: { x: 460, y: 360 }, ports: [{ name: 'Fa0/1', type: 'rj45', speed: '1G' }, { name: 'Fa0/2', type: 'rj45', speed: '1G' }] }
    ],
    starterCables: [],
    tasks: [
      {
        id: 't1',
        label: 'Hubungkan Laptop A <-> Laptop B dengan kabel UTP Crossover',
        weight: 50,
        hint: 'Di dock atas Topologi pilih "Kabel Manual" dan ubah dropdown media menjadi "UTP Crossover", lalu klik Laptop A (eth0) -> Laptop B (eth0).',
        evaluator: { type: 'cable-wiring-correct', fromKey: 'lptA', toKey: 'lptB', expectedWiring: 'cross', strictExplicit: true }
      },
      {
        id: 't2',
        label: 'Hubungkan Laptop C <-> Switch Lab dengan kabel UTP Straight-Through',
        weight: 50,
        hint: 'Ubah dropdown media menjadi "UTP Straight-Through", lalu hubungkan Laptop C (eth0) -> Switch Lab (Fa0/1) hingga kedua lampu link hijau.',
        evaluator: { type: 'cable-wiring-correct', fromKey: 'lptC', toKey: 'sw1', expectedWiring: 'straight', strictExplicit: true }
      }
    ]
  },
  {
    id: 'bs-1-2-first-ping',
    code: 'L1.2',
    track: 'basic-syllabus',
    levelNumber: 1,
    level: 'Level 1 — Koneksi Fisik',
    title: 'Lab 1.2: Ping Pertama (2 Laptop + IP Statis)',
    estimatedMinutes: 10,
    setupMode: 'topology-canvas',
    description: 'Hubungkan 2 laptop secara peer-to-peer menggunakan kabel Crossover, konfigurasi IP statis satu subnet (192.168.1.0/24), lalu uji konektivitas dengan Ping.',
    commonMistakes: 'Memberikan IP identik (konflik IPv4) atau menaruh kedua laptop di subnet berbeda (mis. .1.x vs .2.x).',
    starterDevices: [
      { key: 'lptA', name: 'Laptop A', type: 'laptop', category: 'endDevice', logicalPos: { x: 220, y: 260 }, ports: [{ name: 'eth0', type: 'rj45', speed: '1G' }], network: { connectionMode: 'static' } },
      { key: 'lptB', name: 'Laptop B', type: 'laptop', category: 'endDevice', logicalPos: { x: 540, y: 260 }, ports: [{ name: 'eth0', type: 'rj45', speed: '1G' }], network: { connectionMode: 'static' } }
    ],
    starterCables: [],
    tasks: [
      {
        id: 't1',
        label: 'Sambungkan Laptop A <-> Laptop B dengan kabel UTP Crossover (Link Hijau)',
        weight: 30,
        hint: 'Pilih Kabel Manual -> "UTP Crossover", sambungkan eth0 Laptop A ke eth0 Laptop B.',
        evaluator: { type: 'cable-wiring-correct', fromKey: 'lptA', toKey: 'lptB', expectedWiring: 'cross', strictExplicit: true }
      },
      {
        id: 't2',
        label: 'Atur IP statis 192.168.1.0/24 yang berbeda pada Laptop A & Laptop B',
        weight: 35,
        hint: 'Klik Laptop A -> Desktop -> IP Configuration -> pilih Static -> isi 192.168.1.10 / 255.255.255.0. Ulangi pada Laptop B dengan 192.168.1.11.',
        evaluator: { type: 'static-ip-pair', keys: ['lptA', 'lptB'], cidr: '192.168.1.0/24' }
      },
      {
        id: 't3',
        label: 'Uji Ping berhasil dari Laptop A menuju Laptop B',
        weight: 35,
        hint: 'Klik alat "Simple PDU" di dock atas lalu klik Laptop A -> Laptop B (atau lewat Desktop -> Command Prompt -> ping 192.168.1.11).',
        evaluator: { type: 'ping-pair-success', fromKey: 'lptA', toKey: 'lptB' }
      }
    ]
  },

  // =========================================================================
  // LEVEL 2 — Switching & VLAN
  // =========================================================================
  {
    id: 'bs-2-1-switch-vlan',
    code: 'L2.1',
    track: 'basic-syllabus',
    levelNumber: 2,
    level: 'Level 2 — Switching & VLAN',
    title: 'Lab 2.1: Switch & Isolasi VLAN (Divisi A & B)',
    estimatedMinutes: 15,
    setupMode: 'topology-canvas',
    description: 'Pisahkan 4 PC pada 1 Switch menjadi 2 jaringan logis terisolasi: VLAN 10 (Divisi A: 192.168.10.0/24) dan VLAN 20 (Divisi B: 192.168.20.0/24), lalu buktikan bahwa Ping antar-VLAN terblokir.',
    commonMistakes: 'Lupa mengubah mode port switch ke Access VLAN 10/20 sehingga semua PC masih berada di VLAN 1.',
    starterDevices: [
      { key: 'sw1', name: 'SW-Utama', type: 'managed-switch', category: 'distribution', logicalPos: { x: 380, y: 150 }, ports: [{ name: 'Fa0/1' }, { name: 'Fa0/2' }, { name: 'Fa0/3' }, { name: 'Fa0/4' }, { name: 'Gi0/1' }] },
      { key: 'pcA1', name: 'PC-DivA-1', type: 'pc', category: 'endDevice', logicalPos: { x: 130, y: 340 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.11', subnet: '255.255.255.0', connectionMode: 'static' } },
      { key: 'pcA2', name: 'PC-DivA-2', type: 'pc', category: 'endDevice', logicalPos: { x: 295, y: 340 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.12', subnet: '255.255.255.0', connectionMode: 'static' } },
      { key: 'pcB1', name: 'PC-DivB-1', type: 'pc', category: 'endDevice', logicalPos: { x: 465, y: 340 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.20.11', subnet: '255.255.255.0', connectionMode: 'static' } },
      { key: 'pcB2', name: 'PC-DivB-2', type: 'pc', category: 'endDevice', logicalPos: { x: 630, y: 340 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.20.12', subnet: '255.255.255.0', connectionMode: 'static' } }
    ],
    starterCables: [
      { from: 'pcA1', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/1' },
      { from: 'pcA2', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/2' },
      { from: 'pcB1', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/3' },
      { from: 'pcB2', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/4' }
    ],
    tasks: [
      {
        id: 't1',
        label: 'Atur port Fa0/1 & Fa0/2 pada SW-Utama sebagai Access VLAN 10, serta Fa0/3 & Fa0/4 sebagai Access VLAN 20',
        weight: 40,
        hint: 'Klik SW-Utama -> tab Config -> set Mode=Access & VLAN=10 untuk Fa0/1–Fa0/2, dan VLAN=20 untuk Fa0/3–Fa0/4 (atau via CLI: interface Fa0/1 -> switchport mode access -> switchport access vlan 10).',
        evaluator: { type: 'vlans-configured', vlans: [10, 20] }
      },
      {
        id: 't2',
        label: 'Ping sesama Divisi A (PC-DivA-1 -> PC-DivA-2) BERHASIL',
        weight: 30,
        hint: 'Kirim Simple PDU dari PC-DivA-1 ke PC-DivA-2 (sama-sama di VLAN 10).',
        evaluator: { type: 'ping-pair-success', fromKey: 'pcA1', toKey: 'pcA2' }
      },
      {
        id: 't3',
        label: 'Buktikan isolasi VLAN: Ping lintas divisi (PC-DivA-1 -> PC-DivB-1) TERBLOKIR',
        weight: 30,
        hint: 'Pastikan port Fa0/1 berada di VLAN 10 dan Fa0/3 di VLAN 20. Tanpa Router, Ping antar-VLAN otomatis terblokir.',
        evaluator: { type: 'ping-pair-blocked', fromKey: 'pcA1', toKey: 'pcB1' }
      }
    ]
  },
  {
    id: 'bs-2-2-trunking',
    code: 'L2.2',
    track: 'basic-syllabus',
    levelNumber: 2,
    level: 'Level 2 — Switching & VLAN',
    title: 'Lab 2.2: Trunking Antar Switch (VLAN 10 & 20)',
    estimatedMinutes: 15,
    setupMode: 'topology-canvas',
    description: 'Divisi A & B kini tersebar di 2 Switch (SW-1 dan SW-2). Konfigurasikan port uplink Gi0/1 pada kedua Switch menjadi mode Trunk (allowed VLAN 10,20) agar trafik VLAN melintasi kedua Switch.',
    commonMistakes: 'Mengubah Trunk hanya di satu sisi Switch saja atau lupa memasukkan VLAN 10,20 ke daftar Allowed VLANs.',
    starterDevices: [
      {
        key: 'sw1', name: 'SW-1', type: 'managed-switch', category: 'distribution', logicalPos: { x: 240, y: 160 },
        ports: [{ name: 'Fa0/1' }, { name: 'Fa0/2' }, { name: 'Gi0/1' }],
        interfaces: {
          'Fa0/1': { mode: 'access', vlan: 10, allowedVlans: [10], status: 'up' },
          'Fa0/2': { mode: 'access', vlan: 20, allowedVlans: [20], status: 'up' },
          'Gi0/1': { mode: 'access', vlan: 1, allowedVlans: [1], status: 'up' }
        }
      },
      {
        key: 'sw2', name: 'SW-2', type: 'managed-switch', category: 'distribution', logicalPos: { x: 540, y: 160 },
        ports: [{ name: 'Fa0/1' }, { name: 'Fa0/2' }, { name: 'Gi0/1' }],
        interfaces: {
          'Fa0/1': { mode: 'access', vlan: 10, allowedVlans: [10], status: 'up' },
          'Fa0/2': { mode: 'access', vlan: 20, allowedVlans: [20], status: 'up' },
          'Gi0/1': { mode: 'access', vlan: 1, allowedVlans: [1], status: 'up' }
        }
      },
      { key: 'pcA1', name: 'PC-DivA-1', type: 'pc', category: 'endDevice', logicalPos: { x: 150, y: 340 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.11', subnet: '255.255.255.0', connectionMode: 'static' } },
      { key: 'pcB1', name: 'PC-DivB-1', type: 'pc', category: 'endDevice', logicalPos: { x: 310, y: 340 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.20.11', subnet: '255.255.255.0', connectionMode: 'static' } },
      { key: 'pcA2', name: 'PC-DivA-2', type: 'pc', category: 'endDevice', logicalPos: { x: 470, y: 340 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.12', subnet: '255.255.255.0', connectionMode: 'static' } },
      { key: 'pcB2', name: 'PC-DivB-2', type: 'pc', category: 'endDevice', logicalPos: { x: 630, y: 340 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.20.12', subnet: '255.255.255.0', connectionMode: 'static' } }
    ],
    starterCables: [
      { from: 'pcA1', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/1' },
      { from: 'pcB1', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/2' },
      { from: 'sw1', to: 'sw2', cableCategory: 'utp-cross', portSource: 'Gi0/1', portDestination: 'Gi0/1' },
      { from: 'pcA2', to: 'sw2', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/1' },
      { from: 'pcB2', to: 'sw2', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/2' }
    ],
    tasks: [
      {
        id: 't1',
        label: 'Konfigurasi port uplink Gi0/1 pada SW-1 & SW-2 menjadi mode Trunk (Allowed VLAN 10,20)',
        weight: 40,
        hint: 'Buka Config (atau CLI) SW-1 dan SW-2 -> ubah port Gi0/1 ke Mode=Trunk dan isi Allowed VLAN=10,20 -> Simpan.',
        evaluator: { type: 'trunk-port-configured', minCount: 2, requiredVlans: [10, 20] }
      },
      {
        id: 't2',
        label: 'Ping PC-DivA-1 (SW-1) -> PC-DivA-2 (SW-2) BERHASIL melewati Trunk',
        weight: 30,
        hint: 'Setelah kedua port Gi0/1 menjadi Trunk 10,20, kirim Simple PDU dari PC-DivA-1 ke PC-DivA-2.',
        evaluator: { type: 'ping-pair-success', fromKey: 'pcA1', toKey: 'pcA2' }
      },
      {
        id: 't3',
        label: 'Ping PC-DivB-1 (SW-1) -> PC-DivB-2 (SW-2) BERHASIL melewati Trunk',
        weight: 30,
        hint: 'Kirim Simple PDU dari PC-DivB-1 ke PC-DivB-2 untuk membuktikan VLAN 20 juga lolos lewat Trunk.',
        evaluator: { type: 'ping-pair-success', fromKey: 'pcB1', toKey: 'pcB2' }
      }
    ]
  },

  // =========================================================================
  // LEVEL 3 — Routing & Gateway
  // =========================================================================
  {
    id: 'bs-3-1-intervlan',
    code: 'L3.1',
    track: 'basic-syllabus',
    levelNumber: 3,
    level: 'Level 3 — Routing & Gateway',
    title: 'Lab 3.1: Default Gateway & Inter-VLAN (Router-on-a-Stick)',
    estimatedMinutes: 15,
    setupMode: 'topology-canvas',
    description: 'Hubungkan Divisi A (VLAN 10) dan Divisi B (VLAN 20) melalui 1 Router menggunakan sub-interface 802.1Q (Gi0/0.10 = 192.168.10.1 & Gi0/0.20 = 192.168.20.1) lalu isi Default Gateway pada kedua PC.',
    commonMistakes: 'Lupa mengisi Default Gateway di PC tujuan (Echo Reply tidak bisa kembali ke router).',
    starterDevices: [
      { key: 'r1', name: 'Router-Core', type: 'router', category: 'core', logicalPos: { x: 380, y: 110 }, ports: [{ name: 'Gi0/0' }, { name: 'Gi0/1' }] },
      {
        key: 'sw1', name: 'SW-1', type: 'managed-switch', category: 'distribution', logicalPos: { x: 380, y: 240 },
        ports: [{ name: 'Fa0/1' }, { name: 'Fa0/2' }, { name: 'Gi0/1' }],
        interfaces: {
          'Fa0/1': { mode: 'access', vlan: 10, allowedVlans: [10], status: 'up' },
          'Fa0/2': { mode: 'access', vlan: 20, allowedVlans: [20], status: 'up' },
          'Gi0/1': { mode: 'trunk', vlan: 1, allowedVlans: [10, 20], status: 'up' }
        }
      },
      { key: 'pcA', name: 'PC-DivisiA', type: 'pc', category: 'endDevice', logicalPos: { x: 210, y: 380 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.11', subnet: '255.255.255.0', gateway: '', connectionMode: 'static' } },
      { key: 'pcB', name: 'PC-DivisiB', type: 'pc', category: 'endDevice', logicalPos: { x: 550, y: 380 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.20.11', subnet: '255.255.255.0', gateway: '', connectionMode: 'static' } }
    ],
    starterCables: [
      { from: 'pcA', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/1' },
      { from: 'pcB', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/2' },
      { from: 'sw1', to: 'r1', cableCategory: 'utp-straight', portSource: 'Gi0/1', portDestination: 'Gi0/0' }
    ],
    tasks: [
      {
        id: 't1',
        label: 'Buat Sub-Interface VLAN 10 (192.168.10.1/24) & VLAN 20 (192.168.20.1/24) pada Router-Core Gi0/0',
        weight: 40,
        hint: 'Klik Router-Core -> Config -> Sub-Interface VLAN -> tambah Gi0/0 VLAN 10 IP 192.168.10.1 & VLAN 20 IP 192.168.20.1 (atau via CLI: interface Gi0/0.10 -> encapsulation dot1q 10 -> ip address 192.168.10.1 255.255.255.0).',
        evaluator: { type: 'subinterface-configured', deviceKey: 'r1', vlans: [10, 20] }
      },
      {
        id: 't2',
        label: 'Isi Default Gateway 192.168.10.1 pada PC-DivisiA dan 192.168.20.1 pada PC-DivisiB',
        weight: 25,
        hint: 'Buka Desktop -> IP Configuration pada kedua PC lalu isi kolom Default Gateway sesuai IP sub-interface VLAN masing-masing.',
        evaluator: { type: 'host-gateways-valid', entries: [{ key: 'pcA', gateway: '192.168.10.1' }, { key: 'pcB', gateway: '192.168.20.1' }] }
      },
      {
        id: 't3',
        label: 'Uji Inter-VLAN Ping PC-DivisiA -> PC-DivisiB BERHASIL lewat Router-Core',
        weight: 35,
        hint: 'Kirim Simple PDU dari PC-DivisiA ke PC-DivisiB; perhatikan paket melompat naik ke Router-Core lalu turun ke PC-DivisiB.',
        evaluator: { type: 'ping-pair-success', fromKey: 'pcA', toKey: 'pcB' }
      }
    ]
  },
  {
    id: 'bs-3-2-static-routing',
    code: 'L3.2',
    track: 'basic-syllabus',
    levelNumber: 3,
    level: 'Level 3 — Routing & Gateway',
    title: 'Lab 3.2: Static Routing Dasar (2 Router)',
    estimatedMinutes: 15,
    setupMode: 'topology-canvas',
    description: 'Hubungkan jaringan LAN A (192.168.10.0/24 di R1) ke jaringan Server (192.168.99.0/24 di R2) melewati link transit 10.0.0.0/30 dengan menambahkan Static Route dua arah.',
    commonMistakes: 'Menambahkan static route hanya di R1 tanpa rute balik di R2 sehingga balasan ICMP timed out.',
    starterDevices: [
      { key: 'pc1', name: 'PC-LAN', type: 'pc', category: 'endDevice', logicalPos: { x: 110, y: 250 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.10', subnet: '255.255.255.0', gateway: '192.168.10.1', connectionMode: 'static' } },
      {
        key: 'r1', name: 'Router-R1', type: 'router', category: 'core', logicalPos: { x: 290, y: 250 },
        ports: [{ name: 'ether1' }, { name: 'ether2' }],
        interfaces: {
          'ether1': { ip: '192.168.10.1', prefix: 24, subnet: '255.255.255.0', status: 'up', mode: 'routed' },
          'ether2': { ip: '10.0.0.1', prefix: 30, subnet: '255.255.255.252', status: 'up', mode: 'routed' }
        }
      },
      {
        key: 'r2', name: 'Router-R2', type: 'router', category: 'core', logicalPos: { x: 480, y: 250 },
        ports: [{ name: 'ether1' }, { name: 'ether2' }],
        interfaces: {
          'ether1': { ip: '10.0.0.2', prefix: 30, subnet: '255.255.255.252', status: 'up', mode: 'routed' },
          'ether2': { ip: '192.168.99.1', prefix: 24, subnet: '255.255.255.0', status: 'up', mode: 'routed' }
        }
      },
      { key: 'srv', name: 'Server-Pusat', type: 'server', category: 'core', logicalPos: { x: 660, y: 250 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.99.10', subnet: '255.255.255.0', gateway: '192.168.99.1', connectionMode: 'static' } }
    ],
    starterCables: [
      { from: 'pc1', to: 'r1', cableCategory: 'utp-cross', portSource: 'eth0', portDestination: 'ether1' },
      { from: 'r1', to: 'r2', cableCategory: 'utp-cross', portSource: 'ether2', portDestination: 'ether1' },
      { from: 'r2', to: 'srv', cableCategory: 'utp-cross', portSource: 'ether2', portDestination: 'eth0' }
    ],
    tasks: [
      {
        id: 't1',
        label: 'Tambahkan Static Route di Router-R1 menuju 192.168.99.0/24 via 10.0.0.2',
        weight: 35,
        hint: 'Klik Router-R1 -> Config -> Static Routing -> isi Network=192.168.99.0, Prefix=24, Next-Hop=10.0.0.2 (atau CLI: ip route 192.168.99.0 255.255.255.0 10.0.0.2).',
        evaluator: { type: 'static-route-present', deviceKey: 'r1', dstNetwork: '192.168.99.0', prefix: 24, gateway: '10.0.0.2' }
      },
      {
        id: 't2',
        label: 'Tambahkan Static Route balik di Router-R2 menuju 192.168.10.0/24 via 10.0.0.1',
        weight: 35,
        hint: 'Klik Router-R2 -> Config -> Static Routing -> isi Network=192.168.10.0, Prefix=24, Next-Hop=10.0.0.1.',
        evaluator: { type: 'static-route-present', deviceKey: 'r2', dstNetwork: '192.168.10.0', prefix: 24, gateway: '10.0.0.1' }
      },
      {
        id: 't3',
        label: 'Uji Ping PC-LAN -> Server-Pusat (192.168.99.10) BERHASIL',
        weight: 30,
        hint: 'Kirim Simple PDU dari PC-LAN ke Server-Pusat dan pastikan status 200/Reply sukses.',
        evaluator: { type: 'ping-pair-success', fromKey: 'pc1', toKey: 'srv' }
      }
    ]
  },

  // =========================================================================
  // LEVEL 4 — Layanan Jaringan (Services)
  // =========================================================================
  {
    id: 'bs-4-1-dhcp-server',
    code: 'L4.1',
    track: 'basic-syllabus',
    levelNumber: 4,
    level: 'Level 4 — Layanan Jaringan',
    title: 'Lab 4.1: DHCP Server Otomatis (DORA)',
    estimatedMinutes: 12,
    setupMode: 'topology-canvas',
    description: 'Aktifkan DHCP Server Pool (192.168.10.100–200) pada Server-DHCP agar ketiga komputer klien mendapatkan IPv4, Subnet Mask, Gateway, dan DNS secara otomatis tanpa setting manual.',
    commonMistakes: 'Lupa menyalakan toggle DHCP ON di tab Services atau PC masih berada pada mode IP Static.',
    starterDevices: [
      { key: 'srv', name: 'Server-DHCP', type: 'server', category: 'core', logicalPos: { x: 380, y: 110 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.1', subnet: '255.255.255.0', connectionMode: 'static' } },
      { key: 'sw1', name: 'SW-Lab', type: 'managed-switch', category: 'distribution', logicalPos: { x: 380, y: 235 }, ports: [{ name: 'Gi0/1' }, { name: 'Fa0/1' }, { name: 'Fa0/2' }, { name: 'Fa0/3' }] },
      { key: 'pc1', name: 'PC-1', type: 'pc', category: 'endDevice', logicalPos: { x: 180, y: 375 }, ports: [{ name: 'eth0' }], network: { ip: '', connectionMode: 'dhcp' } },
      { key: 'pc2', name: 'PC-2', type: 'pc', category: 'endDevice', logicalPos: { x: 380, y: 375 }, ports: [{ name: 'eth0' }], network: { ip: '', connectionMode: 'dhcp' } },
      { key: 'pc3', name: 'PC-3', type: 'pc', category: 'endDevice', logicalPos: { x: 580, y: 375 }, ports: [{ name: 'eth0' }], network: { ip: '', connectionMode: 'dhcp' } }
    ],
    starterCables: [
      { from: 'srv', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Gi0/1' },
      { from: 'pc1', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/1' },
      { from: 'pc2', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/2' },
      { from: 'pc3', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/3' }
    ],
    tasks: [
      {
        id: 't1',
        label: 'Aktifkan DHCP Server Pool (192.168.10.100 - 192.168.10.200) di Server-DHCP',
        weight: 35,
        hint: 'Klik Server-DHCP -> tab Services -> DHCP Server -> centang DHCP ON -> isi Start 192.168.10.100, End 192.168.10.200, Gateway 192.168.10.1 -> Simpan DHCP Pool.',
        evaluator: { type: 'dhcp-server-enabled' }
      },
      {
        id: 't2',
        label: 'Dapatkan IP otomatis (DHCP Lease) pada ketiga komputer (PC-1, PC-2, PC-3)',
        weight: 40,
        hint: 'Buka masing-masing PC -> Desktop -> IP Configuration -> pastikan mode DHCP lalu klik "Minta DHCP" (atau di Command Prompt ketik ipconfig /renew).',
        evaluator: { type: 'dhcp-all-clients-leased', clientKeys: ['pc1', 'pc2', 'pc3'], cidr: '192.168.10.0/24' }
      },
      {
        id: 't3',
        label: 'Uji Ping berhasil dari PC-1 ke Server-DHCP (192.168.10.1)',
        weight: 25,
        hint: 'Gunakan Simple PDU dari PC-1 ke Server-DHCP untuk memastikan IP hasil DHCP bekerja.',
        evaluator: { type: 'ping-pair-success', fromKey: 'pc1', toKey: 'srv' }
      }
    ]
  },
  {
    id: 'bs-4-2-dns-web',
    code: 'L4.2',
    track: 'basic-syllabus',
    levelNumber: 4,
    level: 'Level 4 — Layanan Jaringan',
    title: 'Lab 4.2: DNS & Web Server Lokal (www.sekolah.local)',
    estimatedMinutes: 15,
    setupMode: 'topology-canvas',
    description: 'Aktifkan layanan HTTP Web Server dan DNS Server pada Server-WebDNS (192.168.99.10), daftarkan A Record www.sekolah.local, lalu buka alamat domain tersebut lewat Web Browser PC.',
    commonMistakes: 'Lupa mengisi DNS Server 192.168.99.10 pada PC-Klien atau layanan HTTP/DNS masih OFF.',
    starterDevices: [
      {
        key: 'srv', name: 'Server-WebDNS', type: 'server', category: 'core', logicalPos: { x: 600, y: 230 },
        ports: [{ name: 'eth0' }],
        network: {
          ip: '192.168.99.10', subnet: '255.255.255.0', gateway: '192.168.99.1', connectionMode: 'static',
          services: {
            http: { enabled: false, title: 'Portal Sekolah Lokal', htmlContent: '<h1>Selamat Datang di Portal Sekolah!</h1><p>Server HTTP &amp; DNS Lokal berjalan normal.</p>' },
            dns: { enabled: false, records: [] }
          }
        }
      },
      {
        key: 'rtr', name: 'Router-GW', type: 'router', category: 'core', logicalPos: { x: 400, y: 230 },
        ports: [{ name: 'ether1' }, { name: 'ether2' }],
        interfaces: {
          'ether1': { ip: '192.168.10.1', prefix: 24, subnet: '255.255.255.0', status: 'up', mode: 'routed' },
          'ether2': { ip: '192.168.99.1', prefix: 24, subnet: '255.255.255.0', status: 'up', mode: 'routed' }
        }
      },
      { key: 'sw1', name: 'SW-Lab', type: 'managed-switch', category: 'distribution', logicalPos: { x: 240, y: 230 }, ports: [{ name: 'Gi0/1' }, { name: 'Fa0/1' }] },
      { key: 'pc1', name: 'PC-Klien', type: 'pc', category: 'endDevice', logicalPos: { x: 100, y: 230 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.100', subnet: '255.255.255.0', gateway: '192.168.10.1', dns: '', connectionMode: 'static' } }
    ],
    starterCables: [
      { from: 'pc1', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/1' },
      { from: 'sw1', to: 'rtr', cableCategory: 'utp-straight', portSource: 'Gi0/1', portDestination: 'ether1' },
      { from: 'rtr', to: 'srv', cableCategory: 'utp-cross', portSource: 'ether2', portDestination: 'eth0' }
    ],
    tasks: [
      {
        id: 't1',
        label: 'Aktifkan layanan HTTP/Web Server pada Server-WebDNS',
        weight: 25,
        hint: 'Klik Server-WebDNS -> tab Services -> HTTP / Web -> centang HTTP ON -> Simpan Web Server.',
        evaluator: { type: 'http-service-enabled', deviceKey: 'srv' }
      },
      {
        id: 't2',
        label: 'Aktifkan DNS Server & tambah A Record: www.sekolah.local -> 192.168.99.10',
        weight: 35,
        hint: 'Klik Server-WebDNS -> tab Services -> DNS -> centang DNS ON -> isi Domain "www.sekolah.local", IP "192.168.99.10" -> Tambah Record DNS.',
        evaluator: { type: 'dns-record-present', deviceKey: 'srv', domain: 'www.sekolah.local', ip: '192.168.99.10' }
      },
      {
        id: 't3',
        label: 'Isi DNS Server 192.168.99.10 di PC-Klien lalu buka http://www.sekolah.local via Web Browser (200 OK)',
        weight: 40,
        hint: 'Buka PC-Klien -> Desktop -> IP Configuration -> isi DNS Server 192.168.99.10 -> Simpan -> pindah ke Web Browser -> buka www.sekolah.local.',
        evaluator: { type: 'http-browse-success', fromKey: 'pc1', url: 'www.sekolah.local' }
      }
    ]
  },

  // =========================================================================
  // LEVEL 5 — Jaringan Lengkap (Mini Internet)
  // =========================================================================
  {
    id: 'bs-5-1-nat-internet',
    code: 'L5.1',
    track: 'basic-syllabus',
    levelNumber: 5,
    level: 'Level 5 — Mini Internet',
    title: 'Lab 5.1: NAT Masquerade ke Mini Internet',
    estimatedMinutes: 15,
    setupMode: 'topology-canvas',
    description: 'Hubungkan LAN privat (192.168.10.0/24) ke simulasi Internet publik (Cloud ISP & Web Publik 203.0.113.10) dengan mengonfigurasi Default Route 0.0.0.0/0 dan NAT Masquerade pada Router Edge.',
    commonMistakes: 'Lupa menyalakan NAT Masquerade sehingga IP privat 192.168.10.100 ditolak saat mencoba keluar ke IP publik 203.0.113.10.',
    starterDevices: [
      { key: 'pc1', name: 'PC-LAN', type: 'pc', category: 'endDevice', logicalPos: { x: 95, y: 240 }, ports: [{ name: 'eth0' }], network: { ip: '192.168.10.100', subnet: '255.255.255.0', gateway: '192.168.10.1', dns: '203.0.113.10', connectionMode: 'static' } },
      { key: 'sw1', name: 'SW-LAN', type: 'managed-switch', category: 'distribution', logicalPos: { x: 225, y: 240 }, ports: [{ name: 'Fa0/1' }, { name: 'Gi0/1' }] },
      {
        key: 'redge', name: 'Router-Edge', type: 'router', category: 'core', logicalPos: { x: 375, y: 240 },
        ports: [{ name: 'ether1' }, { name: 'ether2' }],
        interfaces: {
          'ether1': { ip: '192.168.10.1', prefix: 24, subnet: '255.255.255.0', status: 'up', mode: 'routed' },
          'ether2': { ip: '203.0.113.2', prefix: 24, subnet: '255.255.255.0', status: 'up', mode: 'routed' }
        }
      },
      { key: 'isp', name: 'Cloud-ISP', type: 'isp', category: 'core', logicalPos: { x: 525, y: 240 }, ports: [{ name: 'wan0' }, { name: 'sfp-wan1' }], network: { ip: '203.0.113.1', subnet: '255.255.255.0', connectionMode: 'static' } },
      {
        key: 'webpub', name: 'Web-Publik', type: 'server', category: 'core', logicalPos: { x: 675, y: 240 },
        ports: [{ name: 'eth0' }],
        network: {
          ip: '203.0.113.10', subnet: '255.255.255.0', gateway: '203.0.113.1', connectionMode: 'static',
          services: {
            http: { enabled: true, title: 'Mini Internet — www.internet.sim', htmlContent: '<h1>Koneksi Internet Berhasil!</h1><p>Paket LAN Anda berhasil ditranslasikan melalui NAT Masquerade ke jaringan publik.</p>' },
            dns: { enabled: true, records: [{ domain: 'www.internet.sim', type: 'A', ip: '203.0.113.10' }] }
          }
        }
      }
    ],
    starterCables: [
      { from: 'pc1', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/1' },
      { from: 'sw1', to: 'redge', cableCategory: 'utp-straight', portSource: 'Gi0/1', portDestination: 'ether1' },
      { from: 'redge', to: 'isp', cableCategory: 'utp-cross', portSource: 'ether2', portDestination: 'wan0' },
      { from: 'isp', to: 'webpub', cableCategory: 'utp-cross', portSource: 'sfp-wan1', portDestination: 'eth0' }
    ],
    tasks: [
      {
        id: 't1',
        label: 'Tambahkan Default Route 0.0.0.0/0 via 203.0.113.1 pada Router-Edge',
        weight: 30,
        hint: 'Klik Router-Edge -> Config -> Static Routing -> isi Network=0.0.0.0, Prefix=0, Next-Hop=203.0.113.1 (atau CLI: ip route 0.0.0.0 0.0.0.0 203.0.113.1).',
        evaluator: { type: 'static-route-present', deviceKey: 'redge', dstNetwork: '0.0.0.0', prefix: 0, gateway: '203.0.113.1' }
      },
      {
        id: 't2',
        label: 'Aktifkan NAT Masquerade / Overload pada interface WAN (ether2) Router-Edge',
        weight: 35,
        hint: 'Klik Router-Edge -> Config -> NAT Masquerade -> centang NAT Aktif -> pilih ether2 -> klik Terapkan NAT.',
        evaluator: { type: 'nat-masquerade-enabled', deviceKey: 'redge' }
      },
      {
        id: 't3',
        label: 'Uji Ping ke 203.0.113.10 dan buka www.internet.sim dari Web Browser PC-LAN (200 OK)',
        weight: 35,
        hint: 'Buka PC-LAN -> Desktop -> Web Browser -> ketik www.internet.sim -> klik Buka.',
        evaluator: { type: 'http-browse-success', fromKey: 'pc1', url: 'www.internet.sim' }
      }
    ]
  },
  {
    id: 'bs-5-2-wifi-complete',
    code: 'L5.2',
    track: 'basic-syllabus',
    levelNumber: 5,
    level: 'Level 5 — Mini Internet',
    title: 'Lab 5.2: Integrasi Wi-Fi Access Point (Jaringan Siap Pakai)',
    estimatedMinutes: 15,
    setupMode: 'topology-canvas',
    description: 'Lengkapi Mini Internet dengan Access Point Wi-Fi ber-password WPA2. Hubungkan Laptop & Smartphone secara nirkabel, dapatkan IP otomatis via DHCP, lalu akses Web Lokal & Internet!',
    commonMistakes: 'Password WPA2 yang diketik di klien berbeda dengan password di Access Point atau DHCP klien belum diminta.',
    starterDevices: [
      { key: 'lpt', name: 'Laptop-WiFi', type: 'laptop', category: 'endDevice', logicalPos: { x: 110, y: 150 }, ports: [{ name: 'eth0', type: 'rj45' }, { name: 'wlan0', type: 'wireless' }], network: { ip: '', connectionMode: 'dhcp' } },
      { key: 'hp', name: 'Smartphone-Siswa', type: 'smartphone', slotId: 'pt-smartphone', category: 'endDevice', logicalPos: { x: 110, y: 330 }, ports: [{ name: 'wlan0', type: 'wireless' }, { name: 'cell0', type: 'cellular' }], network: { ip: '', connectionMode: 'dhcp' } },
      { key: 'ap1', name: 'AP-Sekolah', type: 'access-point', category: 'distribution', logicalPos: { x: 265, y: 240 }, ports: [{ name: 'eth0', type: 'rj45' }, { name: 'wlan0', type: 'wireless' }], network: { wireless: { enabled: true, ssid: '', security: 'open', password: '', channel: 6 } } },
      { key: 'sw1', name: 'SW-LAN', type: 'managed-switch', category: 'distribution', logicalPos: { x: 400, y: 240 }, ports: [{ name: 'Fa0/1' }, { name: 'Fa0/2' }, { name: 'Gi0/1' }] },
      {
        key: 'srvlokal', name: 'Server-Sekolah', type: 'server', category: 'core', logicalPos: { x: 400, y: 95 },
        ports: [{ name: 'eth0' }],
        network: {
          ip: '192.168.10.2', subnet: '255.255.255.0', gateway: '192.168.10.1', connectionMode: 'static',
          services: {
            http: { enabled: true, title: 'Portal Sekolah Lokal', htmlContent: '<h1>Portal Sekolah Aktif!</h1><p>Berhasil diakses melalui jaringan Wi-Fi Access Point.</p>' },
            dns: { enabled: true, records: [{ domain: 'www.sekolah.local', type: 'A', ip: '192.168.10.2' }] }
          }
        }
      },
      {
        key: 'redge', name: 'Router-Edge', type: 'router', category: 'core', logicalPos: { x: 540, y: 240 },
        ports: [{ name: 'ether1' }, { name: 'ether2' }],
        interfaces: {
          'ether1': { ip: '192.168.10.1', prefix: 24, subnet: '255.255.255.0', status: 'up', mode: 'routed' },
          'ether2': { ip: '203.0.113.2', prefix: 24, subnet: '255.255.255.0', status: 'up', mode: 'routed', natMasquerade: true }
        },
        network: {
          ip: '192.168.10.1', subnet: '255.255.255.0',
          routes: [{ dstNetwork: '0.0.0.0', prefix: 0, gateway: '203.0.113.1', interfaceName: 'ether2' }],
          nat: { masquerade: true, outInterface: 'ether2' },
          dhcp: {
            servers: {
              'ether1': { enabled: true, poolStart: '192.168.10.100', poolEnd: '192.168.10.200', gateway: '192.168.10.1', dns: '192.168.10.2', prefix: 24 }
            }
          }
        }
      },
      { key: 'isp', name: 'Cloud-ISP', type: 'isp', category: 'core', logicalPos: { x: 675, y: 170 }, ports: [{ name: 'wan0' }, { name: 'sfp-wan1' }], network: { ip: '203.0.113.1', subnet: '255.255.255.0', connectionMode: 'static' } },
      {
        key: 'webpub', name: 'Web-Publik', type: 'server', category: 'core', logicalPos: { x: 675, y: 325 },
        ports: [{ name: 'eth0' }],
        network: {
          ip: '203.0.113.10', subnet: '255.255.255.0', gateway: '203.0.113.1', connectionMode: 'static',
          services: {
            http: { enabled: true, title: 'Mini Internet — www.internet.sim', htmlContent: '<h1>Selamat! Lulus Jaringan Lengkap!</h1><p>Klien Wi-Fi Anda berhasil mengakses Mini Internet via NAT.</p>' },
            dns: { enabled: true, records: [{ domain: 'www.internet.sim', type: 'A', ip: '203.0.113.10' }] }
          }
        }
      }
    ],
    starterCables: [
      { from: 'ap1', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/1' },
      { from: 'srvlokal', to: 'sw1', cableCategory: 'utp-straight', portSource: 'eth0', portDestination: 'Fa0/2' },
      { from: 'sw1', to: 'redge', cableCategory: 'utp-straight', portSource: 'Gi0/1', portDestination: 'ether1' },
      { from: 'redge', to: 'isp', cableCategory: 'utp-cross', portSource: 'ether2', portDestination: 'wan0' },
      { from: 'isp', to: 'webpub', cableCategory: 'utp-cross', portSource: 'sfp-wan1', portDestination: 'eth0' }
    ],
    tasks: [
      {
        id: 't1',
        label: 'Atur SSID Wi-Fi (mis. WiFi-Sekolah) & keamanan WPA2 pada AP-Sekolah',
        weight: 25,
        hint: 'Klik AP-Sekolah -> Config -> Pengaturan Wi-Fi Access Point -> isi Nama SSID, pilih WPA2-PSK, isi Password -> Simpan Wi-Fi AP.',
        evaluator: { type: 'ssid-configured', deviceKey: 'ap1', requireWpa2: true }
      },
      {
        id: 't2',
        label: 'Hubungkan Laptop-WiFi & Smartphone-Siswa ke AP-Sekolah dan dapatkan IP DHCP otomatis',
        weight: 35,
        hint: 'Buka Laptop-WiFi -> Desktop -> PC Wireless -> masukkan password WPA2 -> Hubungkan. Ulangi pada Smartphone-Siswa -> Setelan Wi-Fi -> masukkan password -> Hubungkan.',
        evaluator: { type: 'wireless-client-associated', clientKeys: ['lpt', 'hp'], requireDhcp: true }
      },
      {
        id: 't3',
        label: 'Buka www.sekolah.local dan www.internet.sim dari Browser Laptop-WiFi (Lulus Akhir)',
        weight: 40,
        hint: 'Buka Laptop-WiFi -> Desktop -> Web Browser -> uji akses ke www.sekolah.local dan www.internet.sim hingga keduanya 200 OK.',
        evaluator: { type: 'http-browse-success', fromKey: 'lpt', urls: ['www.sekolah.local', 'www.internet.sim'] }
      }
    ]
  }
];
