import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp,
  getDocs,
  writeBatch
} from 'firebase/firestore';
import confetti from 'canvas-confetti';
import {
  Gift,
  Gavel,
  Send,
  Lock,
  Unlock,
  Trophy,
  Heart,
  Plus,
  Trash2,
  Play,
  Share2,
  Volume2,
  VolumeX,
  Image as ImageIcon,
  Clock,
  CheckCircle2,
  Sparkles,
  UserCheck,
  ShieldCheck,
  X,
  LogOut,
  RotateCcw,
  UserPlus,
  ArrowUp,
  ArrowDown,
  Images,
  Eraser,
  ListOrdered,
  Crown,
  AlertTriangle,
  Info,
  Users,
  AtSign
} from 'lucide-react';

// --- CONFIGURAZIONE FIREBASE DELL'UTENTE ---
const firebaseConfig = {
  apiKey: "AIzaSyALmCl34aU9M_IdEv1ySQU-TDFmdfUR5KA",
  authDomain: "asta-natale.firebaseapp.com",
  projectId: "asta-natale",
  storageBucket: "asta-natale.firebasestorage.app",
  messagingSenderId: "996938334505",
  appId: "1:996938334505:web:6f95348043acef84927738"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Suoni sintetici Web Audio API (zero file esterni richiesti)
const playSound = (type, soundEnabled) => {
  if (!soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === 'bid') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'tick') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(750, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.07);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (type === 'win') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, now + idx * 0.1);
        g.gain.setValueAtTime(0.25, now + idx * 0.1);
        g.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.1 + 0.3);
        o.start(now + idx * 0.1);
        o.stop(now + idx * 0.1 + 0.3);
      });
    }
  } catch (e) {
    // Ignora errori autoplay browser
  }
};

// Compressione foto automatica per stare nel piano 100% gratuito Firestore
const compressImage = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_SIZE = 720;
        let width = img.width;
        let height = img.height;
        if (width > height && width > MAX_SIZE) {
          height = Math.round((height * MAX_SIZE) / width);
          width = MAX_SIZE;
        } else if (height > MAX_SIZE) {
          width = Math.round((width * MAX_SIZE) / height);
          height = MAX_SIZE;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.68));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// Cancella tutti i documenti di una collezione a blocchi (limite Firestore: 500 operazioni per batch)
const deleteWholeCollection = async (collectionName) => {
  const snap = await getDocs(collection(db, collectionName));
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  return docs.length;
};

// --- PARTECIPANTI E MENZIONI @ ---
const ONLINE_WINDOW_MS = 75 * 1000; // collegato se si è fatto vivo negli ultimi 75 secondi
const HEARTBEAT_MS = 25 * 1000;
const EVERYONE_TAG = 'tutti';

const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Restituisce i nomi (in minuscolo) menzionati con @ in un testo
const findMentions = (text, names) => {
  const lower = ` ${String(text || '').toLowerCase()} `;
  const found = new Set();
  [...names, EVERYONE_TAG].forEach((n) => {
    const name = String(n || '').trim().toLowerCase();
    if (!name) return;
    const re = new RegExp(`@${escapeRegExp(name)}(?=[\\s.,!?;:)]|$)`, 'i');
    if (re.test(lower)) found.add(name);
  });
  return [...found];
};

const timeAgo = (ms) => {
  if (!ms) return '';
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return 'poco fa';
  if (min < 60) return `${min} min fa`;
  const h = Math.floor(min / 60);
  return h === 1 ? "un'ora fa" : `${h} ore fa`;
};

// Ordinamento "naturale" dei nomi file (IMG_2 prima di IMG_10)
const naturalCompare = (a, b) =>
  String(a || '').localeCompare(String(b || ''), 'it', { numeric: true, sensitivity: 'base' });

const DEMO_ITEMS = [
  {
    title: 'Cesto Natalizio Artigianale Deluxe',
    description: 'Panettone artigianale, prosecco DOCG, torrone morbido e specialità locali.',
    basePrice: 10,
    imageUrl: 'https://images.unsplash.com/photo-1512909006721-3d6018887383?auto=format&fit=crop&w=700&q=80'
  },
  {
    title: 'Cena per 2 Persone in Agriturismo',
    description: 'Menu degustazione completo offerto per la nostra raccolta di beneficenza.',
    basePrice: 20,
    imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=700&q=80'
  },
  {
    title: 'Pacco Sorpresa di Babbo Natale',
    description: 'Regalo misterioso impacchettato a mano... solo per i più coraggiosi!',
    basePrice: 5,
    imageUrl: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=700&q=80'
  }
];

export default function App() {
  const [user, setUser] = useState(null);
  const [guestName, setGuestName] = useState(() => localStorage.getItem('asta_natale_nome') || '');
  const [nameInput, setNameInput] = useState(() => localStorage.getItem('asta_natale_nome') || '');
  const [hasJoined, setHasJoined] = useState(() => Boolean(localStorage.getItem('asta_natale_nome')));

  const [activeTab, setActiveTab] = useState('live'); // 'live' | 'riepilogo' | 'regia'
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Stato asta e admin da Firestore
  const [auctionConfig, setAuctionConfig] = useState({
    adminUid: null,
    adminEmail: null,
    allowedAdminEmails: [],
    timerSeconds: 5,
    charityName: 'Beneficenza di Natale',
    showFinalSummary: false
  });
  const [coAdminEmailInput, setCoAdminEmailInput] = useState('');
  const [items, setItems] = useState([]);
  const [messages, setMessages] = useState([]);

  // Modale Login/Registrazione Admin
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminAuthError, setAdminAuthError] = useState('');
  const [adminAuthLoading, setAdminAuthLoading] = useState(false);

  // Form nuovo articolo (Regia)
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newBasePrice, setNewBasePrice] = useState('5');
  const [newImage, setNewImage] = useState('');
  const [uploadingItem, setUploadingItem] = useState(false);

  // Caricamento multiplo foto (Regia)
  const [batchPhotos, setBatchPhotos] = useState([]); // [{ key, dataUrl, fileName, uploadIndex, title, basePrice }]
  const [batchBasePrice, setBatchBasePrice] = useState('5');
  const [batchReading, setBatchReading] = useState(false);
  const [batchSaving, setBatchSaving] = useState(false);
  const [batchProgress, setBatchProgress] = useState('');
  const uploadCounterRef = useRef(0);

  // Ordine della lista dei regali in attesa: 'number' (N° lotto) | 'upload' (ordine di caricamento)
  const [draftSort, setDraftSort] = useState('number');
  const [clearingChat, setClearingChat] = useState(false);

  // Popup in stile app (al posto di alert/confirm/prompt del browser)
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  // Puntate e chat
  const [chatText, setChatText] = useState('');
  const [participants, setParticipants] = useState([]);
  const [showParticipants, setShowParticipants] = useState(false);
  const [mentionQuery, setMentionQuery] = useState(null); // { start, text } mentre si scrive @...
  const [nowTick, setNowTick] = useState(Date.now());
  const chatInputRef = useRef(null);
  const guestNameRef = useRef(guestName);
  const firstMsgSnapshotRef = useRef(true);
  const [customBid, setCustomBid] = useState('');
  const [biddingBusy, setBiddingBusy] = useState(false);

  // Timer sincronizzato
  const [remainingMs, setRemainingMs] = useState(null);
  const [clockOffset, setClockOffset] = useState(0);
  const lastTickSecondRef = useRef(null);
  const celebratedItemRef = useRef(null);
  const chatBottomRef = useRef(null);

  const isAdmin = Boolean(
    user &&
    !user.isAnonymous &&
    (
      (auctionConfig.adminUid && user.uid === auctionConfig.adminUid) ||
      (user.email &&
        Array.isArray(auctionConfig.allowedAdminEmails) &&
        auctionConfig.allowedAdminEmails.includes(user.email.toLowerCase()))
    )
  );

  const openDialog = (opts) =>
    new Promise((resolve) => setDialog({ id: Date.now(), ...opts, resolve }));
  const showAlert = (message, opts = {}) => openDialog({ kind: 'alert', message, ...opts });
  const showConfirm = (message, opts = {}) => openDialog({ kind: 'confirm', message, ...opts });
  const showPrompt = (message, opts = {}) => openDialog({ kind: 'prompt', message, ...opts });
  const closeDialog = (value) => {
    setDialog((current) => {
      current?.resolve(value);
      return null;
    });
  };
  const showToast = (message, tone = 'error') => {
    clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  };

  // 1. Autenticazione iniziale automatica (trasparente per gli invitati/anziani)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
      } else {
        try {
          await signInAnonymously(auth);
        } catch (err) {
          console.error('Errore accesso ospite:', err);
        }
      }
    });
    return () => unsub();
  }, []);

  // 2. Calcolo offset orologio col server per precisione timer 5s
  useEffect(() => {
    if (!user) return;
    const syncClock = async () => {
      try {
        const ref = doc(db, 'system', `ping_${user.uid}`);
        const t0 = Date.now();
        await setDoc(ref, { ts: serverTimestamp() });
      } catch (e) {
        // fallback locale
      }
    };
    syncClock();
  }, [user]);

  // 3. Sottoscrizione in tempo reale a Configurazione, Articoli e Chat
  useEffect(() => {
    if (!user) return;

    const configRef = doc(db, 'config', 'main');
    const unsubConfig = onSnapshot(configRef, (snap) => {
      if (snap.exists()) {
        setAuctionConfig((prev) => ({ ...prev, ...snap.data() }));
      } else {
        setDoc(configRef, {
          adminUid: null,
          adminEmail: null,
          allowedAdminEmails: [],
          timerSeconds: 5,
          charityName: 'Raccolta Fondi di Natale',
          showFinalSummary: false
        }).catch(() => {});
      }
    });

    const itemsQuery = query(collection(db, 'items'), orderBy('createdAt', 'asc'));
    const unsubItems = onSnapshot(itemsQuery, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setItems(list);
    });

    // Prende gli ULTIMI 150 messaggi (prima venivano presi i primi 150 e i nuovi sparivano)
    const msgQuery = query(collection(db, 'messages'), orderBy('createdAtMs', 'desc'), limit(150));
    firstMsgSnapshotRef.current = true;
    const unsubMsgs = onSnapshot(msgQuery, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
      setMessages(list);

      // Avviso quando qualcuno mi menziona con @ (solo per i messaggi nuovi)
      if (!firstMsgSnapshotRef.current) {
        const myName = (guestNameRef.current || '').trim().toLowerCase();
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const m = change.doc.data();
          if (!myName || m.senderUid === auth.currentUser?.uid) return;
          const mentions = Array.isArray(m.mentions) ? m.mentions : [];
          if (mentions.includes(myName) || mentions.includes(EVERYONE_TAG)) {
            setMentionAlertRef.current?.(m.senderName);
          }
        });
      }
      firstMsgSnapshotRef.current = false;

      setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    });

    const unsubParticipants = onSnapshot(collection(db, 'participants'), (snap) => {
      setParticipants(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubConfig();
      unsubItems();
      unsubMsgs();
      unsubParticipants();
    };
  }, [user]);

  useEffect(() => {
    guestNameRef.current = guestName;
  }, [guestName]);

  // Segnala la mia presenza ogni 25 secondi (così gli altri vedono chi è collegato)
  useEffect(() => {
    if (!user || !hasJoined || !guestName) return;
    const ping = () =>
      setDoc(
        doc(db, 'participants', user.uid),
        { name: guestName, lastSeenMs: Date.now(), isAdmin },
        { merge: true }
      ).catch(() => {});
    ping();
    const interval = setInterval(ping, HEARTBEAT_MS);
    const onVisible = () => document.visibilityState === 'visible' && ping();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user, hasJoined, guestName, isAdmin]);

  // Aggiorna ogni 15s lo stato "collegato / non collegato"
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const activeItem = items.find((i) => i.status === 'active') || null;
  const soldItems = items.filter((i) => i.status === 'sold');
  const draftItems = items.filter((i) => i.status === 'draft');

  // Partecipanti: prima i collegati, poi gli altri; un nome compare una volta sola
  const participantsList = (() => {
    const byName = new Map();
    participants.forEach((p) => {
      const name = String(p.name || '').trim();
      if (!name) return;
      const key = name.toLowerCase();
      const prev = byName.get(key);
      if (!prev || (p.lastSeenMs || 0) > (prev.lastSeenMs || 0)) {
        byName.set(key, { ...p, name, isAdmin: Boolean(p.isAdmin || prev?.isAdmin) });
      } else if (p.isAdmin) {
        prev.isAdmin = true;
      }
    });
    return [...byName.values()]
      .map((p) => ({ ...p, online: nowTick - (p.lastSeenMs || 0) < ONLINE_WINDOW_MS }))
      .sort(
        (a, b) =>
          Number(b.online) - Number(a.online) ||
          a.name.localeCompare(b.name, 'it', { sensitivity: 'base' })
      );
  })();
  const onlineCount = participantsList.filter((p) => p.online).length;
  const participantNames = participantsList.map((p) => p.name);

  // Numerazione lotti
  const maxLotNumber = items.reduce(
    (max, it) => (typeof it.lotNumber === 'number' && it.lotNumber > max ? it.lotNumber : max),
    0
  );
  const nextLotNumber = maxLotNumber + 1;
  const lotSortValue = (it) => (typeof it.lotNumber === 'number' ? it.lotNumber : Number.MAX_SAFE_INTEGER);
  const draftItemsSorted =
    draftSort === 'number'
      ? [...draftItems].sort((a, b) => lotSortValue(a) - lotSortValue(b) || (a.createdAt || 0) - (b.createdAt || 0))
      : [...draftItems].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  // Festeggia quando un oggetto passa a "sold"
  useEffect(() => {
    if (soldItems.length === 0) return;
    const latestSold = [...soldItems].sort((a, b) => (b.soldAtMs || 0) - (a.soldAtMs || 0))[0];
    if (
      latestSold &&
      latestSold.soldAtMs &&
      Date.now() - latestSold.soldAtMs < 8000 &&
      celebratedItemRef.current !== latestSold.id
    ) {
      celebratedItemRef.current = latestSold.id;
      playSound('win', soundEnabled);
      confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.55 }
      });
    }
  }, [soldItems, soundEnabled]);

  // 4. Gestione Countdown di 5 secondi e Assegnazione Automatica
  useEffect(() => {
    if (!activeItem || !activeItem.expiresAtMs) {
      setRemainingMs(null);
      lastTickSecondRef.current = null;
      return;
    }

    const interval = setInterval(() => {
      const now = Date.now() + clockOffset;
      const diff = activeItem.expiresAtMs - now;

      if (diff <= 0) {
        setRemainingMs(0);
        clearInterval(interval);
        finalizeExpiredAuction(activeItem);
      } else {
        setRemainingMs(diff);
        const sec = Math.ceil(diff / 1000);
        if (sec <= 3 && lastTickSecondRef.current !== sec) {
          lastTickSecondRef.current = sec;
          playSound('tick', soundEnabled);
        }
      }
    }, 80);

    return () => clearInterval(interval);
  }, [activeItem?.id, activeItem?.expiresAtMs, clockOffset, soundEnabled]);

  // Chiude automaticamente l'asta allo scadere dei 5 secondi usando una transazione sicura
  const finalizeExpiredAuction = async (itemToClose) => {
    if (!itemToClose) return;
    try {
      const itemRef = doc(db, 'items', itemToClose.id);
      let winnerData = null;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(itemRef);
        if (!snap.exists()) return;
        const data = snap.data();
        if (data.status !== 'active' || !data.expiresAtMs) return;
        if (Date.now() < data.expiresAtMs - 150) return; // Qualcuno ha rilanciato all'ultimo istante!

        transaction.update(itemRef, {
          status: 'sold',
          soldAtMs: Date.now()
        });

        winnerData = {
          title: data.title,
          price: data.currentBid,
          winner: data.highestBidderName || 'Nessuno'
        };
      });

      if (winnerData) {
        await addDoc(collection(db, 'messages'), {
          type: 'win',
          text: `🎉 AGGIUDICATO! "${winnerData.title}" va a ${winnerData.winner} per ${winnerData.price}€!`,
          senderName: 'Battitore',
          createdAtMs: Date.now()
        });
      }
    } catch (e) {
      // Un altro client ha già chiuso la transazione, tutto regolare
    }
  };

  // --- INGRESSO INVITATO (ZERO REGISTRAZIONE) ---
  const handleGuestJoin = (e) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (cleaned.length < 2) return;
    localStorage.setItem('asta_natale_nome', cleaned);
    setGuestName(cleaned);
    setHasJoined(true);
  };

  // --- REGISTRAZIONE / LOGIN AMMINISTRATORE E COLLABORATORI NOMINATI ---
  const claimOrVerifyAdmin = async (loggedUser) => {
    const configRef = doc(db, 'config', 'main');
    let allowed = false;
    const emailLower = (loggedUser.email || '').toLowerCase();

    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(configRef);
      const data = snap.exists() ? snap.data() : {};
      const invitedList = Array.isArray(data.allowedAdminEmails) ? data.allowedAdminEmails : [];

      if (!data.adminUid) {
        // Nessun amministratore registrato: il primo che entra diventa Admin principale
        const updatedList = emailLower && !invitedList.includes(emailLower)
          ? [...invitedList, emailLower]
          : invitedList;
        transaction.set(
          configRef,
          {
            ...data,
            adminUid: loggedUser.uid,
            adminEmail: loggedUser.email || 'Amministratore',
            allowedAdminEmails: updatedList
          },
          { merge: true }
        );
        allowed = true;
      } else if (
        data.adminUid === loggedUser.uid ||
        (emailLower && invitedList.includes(emailLower))
      ) {
        allowed = true;
      } else {
        allowed = false;
      }
    });

    if (!allowed) {
      await signOut(auth);
      await signInAnonymously(auth);
      throw new Error('ACCESSO NEGATO: Questa email non è autorizzata come Battitore/Amministratore.');
    }
  };

  const handleAdminEmailSubmit = async (e) => {
    e.preventDefault();
    setAdminAuthError('');
    setAdminAuthLoading(true);
    try {
      let cred;
      const cleanEmail = adminEmailInput.trim().toLowerCase();
      const isPreAuthorized =
        Array.isArray(auctionConfig.allowedAdminEmails) &&
        auctionConfig.allowedAdminEmails.includes(cleanEmail);

      if (!auctionConfig.adminUid || isPreAuthorized) {
        // Primo admin oppure secondo amministratore nominato: crea l'account al primo accesso o fai login
        try {
          cred = await createUserWithEmailAndPassword(auth, cleanEmail, adminPassInput);
        } catch (err) {
          if (err.code === 'auth/email-already-in-use') {
            cred = await signInWithEmailAndPassword(auth, cleanEmail, adminPassInput);
          } else {
            throw err;
          }
        }
      } else {
        // Non in lista: consenti solo login se era già il primo admin
        cred = await signInWithEmailAndPassword(auth, cleanEmail, adminPassInput);
      }

      await claimOrVerifyAdmin(cred.user);
      if (!hasJoined) {
        const defaultAdminName = 'Battitore 🎅';
        localStorage.setItem('asta_natale_nome', defaultAdminName);
        setGuestName(defaultAdminName);
        setHasJoined(true);
      }
      setShowAdminModal(false);
      setActiveTab('regia');
    } catch (err) {
      setAdminAuthError(
        err.message?.includes('ACCESSO NEGATO')
          ? err.message
          : 'Credenziali non valide o password troppo corta (minimo 6 caratteri).'
      );
    } finally {
      setAdminAuthLoading(false);
    }
  };

  const handleAdminGoogleLogin = async () => {
    setAdminAuthError('');
    setAdminAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      await claimOrVerifyAdmin(cred.user);
      if (!hasJoined) {
        const defaultAdminName = cred.user.displayName || 'Battitore 🎅';
        localStorage.setItem('asta_natale_nome', defaultAdminName);
        setGuestName(defaultAdminName);
        setHasJoined(true);
      }
      setShowAdminModal(false);
      setActiveTab('regia');
    } catch (err) {
      setAdminAuthError(
        err.message?.includes('ACCESSO NEGATO')
          ? err.message
          : 'Impossibile accedere con Google (verifica che Google sia abilitato su Firebase o usa Email e Password).'
      );
    } finally {
      setAdminAuthLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    await signOut(auth);
    await signInAnonymously(auth);
    setActiveTab('live');
  };

  // --- AZIONI PUNTATA E CHAT ---
  const placeBid = async (incrementOrExact, isExact = false) => {
    if (!activeItem || biddingBusy || !guestName) return;
    setBiddingBusy(true);
    try {
      const itemRef = doc(db, 'items', activeItem.id);
      const timerSec = Number(auctionConfig.timerSeconds || 5);
      let placedAmount = 0;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(itemRef);
        if (!snap.exists()) throw new Error('Articolo non trovato');
        const data = snap.data();
        if (data.status !== 'active') throw new Error('Asta già conclusa');
        if (data.expiresAtMs && Date.now() > data.expiresAtMs + 250) {
          throw new Error('Tempo scaduto!');
        }

        const current = Number(data.currentBid || data.basePrice || 0);
        const hasFirstBid = Boolean(data.highestBidderName);

        let nextBid;
        if (isExact) {
          nextBid = Number(incrementOrExact);
          const minAllowed = hasFirstBid ? current + 1 : current;
          if (isNaN(nextBid) || nextBid < minAllowed) {
            throw new Error(`Offerta minima: ${minAllowed}€`);
          }
        } else {
          nextBid = hasFirstBid ? current + Number(incrementOrExact) : current + (incrementOrExact === 0 ? 0 : Number(incrementOrExact));
        }

        placedAmount = nextBid;
        transaction.update(itemRef, {
          currentBid: nextBid,
          highestBidderName: guestName,
          highestBidderUid: user.uid,
          bidCount: Number(data.bidCount || 0) + 1,
          expiresAtMs: Date.now() + timerSec * 1000
        });
      });

      playSound('bid', soundEnabled);
      setCustomBid('');

      await addDoc(collection(db, 'messages'), {
        type: 'bid',
        text: `🎄 ${guestName} ha puntato ${placedAmount}€! (${timerSec}s al termine!)`,
        senderName: guestName,
        amount: placedAmount,
        createdAtMs: Date.now()
      });
    } catch (err) {
      showToast(err.message || 'Impossibile registrare la puntata');
    } finally {
      setBiddingBusy(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const txt = chatText.trim();
    if (!txt || !guestName) return;
    setChatText('');
    setMentionQuery(null);
    await addDoc(collection(db, 'messages'), {
      type: 'chat',
      text: txt,
      mentions: findMentions(txt, participantNames),
      senderName: guestName,
      senderUid: user?.uid || '',
      isAdminSender: isAdmin,
      createdAtMs: Date.now()
    });
  };

  // --- MENZIONI @ IN CHAT ---
  const setMentionAlertRef = useRef(null);
  setMentionAlertRef.current = (senderName) => {
    playSound('win', soundEnabled);
    showToast(`🔔 ${senderName || 'Qualcuno'} ti ha menzionato in chat`, 'info');
  };

  const handleChatChange = (e) => {
    const value = e.target.value;
    setChatText(value);
    const caret = e.target.selectionStart ?? value.length;
    const before = value.slice(0, caret);
    const at = before.lastIndexOf('@');
    if (at === -1 || (at > 0 && !/\s/.test(before[at - 1]))) {
      setMentionQuery(null);
      return;
    }
    const typed = before.slice(at + 1);
    if (typed.length > 25 || typed.includes('\n')) {
      setMentionQuery(null);
      return;
    }
    setMentionQuery({ start: at, end: caret, text: typed });
  };

  const insertMention = (name) => {
    const tag = `@${name} `;
    let next;
    let caretPos;
    if (mentionQuery) {
      next = chatText.slice(0, mentionQuery.start) + tag + chatText.slice(mentionQuery.end);
      caretPos = mentionQuery.start + tag.length;
    } else {
      const sep = chatText && !chatText.endsWith(' ') ? ' ' : '';
      next = chatText + sep + tag;
      caretPos = next.length;
    }
    setChatText(next);
    setMentionQuery(null);
    setTimeout(() => {
      const el = chatInputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(caretPos, caretPos);
      }
    }, 30);
  };

  const mentionSuggestions = mentionQuery
    ? [
        ...(EVERYONE_TAG.startsWith(mentionQuery.text.toLowerCase())
          ? [{ name: EVERYONE_TAG, everyone: true, online: true }]
          : []),
        ...participantsList.filter(
          (p) =>
            p.name.toLowerCase() !== (guestName || '').toLowerCase() &&
            p.name.toLowerCase().includes(mentionQuery.text.toLowerCase())
        )
      ].slice(0, 6)
    : [];

  // Evidenzia le @menzioni dentro un messaggio
  const renderWithMentions = (text) => {
    const names = [...participantNames, EVERYONE_TAG].filter(Boolean).sort((a, b) => b.length - a.length);
    if (names.length === 0 || !String(text).includes('@')) return text;
    const re = new RegExp(`(@(?:${names.map(escapeRegExp).join('|')}))(?=[\\s.,!?;:)]|$)`, 'gi');
    const myName = (guestName || '').toLowerCase();
    return String(text)
      .split(re)
      .map((part, i) => {
        if (i % 2 === 0) return part;
        const who = part.slice(1).toLowerCase();
        const isMine = who === myName || who === EVERYONE_TAG;
        return (
          <span
            key={i}
            className={`font-extrabold rounded px-0.5 ${
              isMine ? 'bg-amber-200 text-amber-900' : 'text-sky-700'
            }`}
          >
            {part}
          </span>
        );
      });
  };

  // --- AZIONI CABINA DI REGIA (SOLO ADMIN) ---
  const handleImageSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file);
      setNewImage(compressed);
    } catch {
      showAlert('Non sono riuscito a leggere questa foto. Prova con un\'altra.', { title: 'Foto non caricata', tone: 'error' });
    }
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!isAdmin || !newTitle.trim()) return;
    setUploadingItem(true);
    try {
      const base = Math.max(1, Number(newBasePrice) || 1);
      await addDoc(collection(db, 'items'), {
        title: newTitle.trim(),
        description: newDesc.trim(),
        basePrice: base,
        currentBid: base,
        imageUrl:
          newImage ||
          'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=700&q=80',
        status: 'draft', // Nascosto a tutti finché l'admin non lo manda in asta
        highestBidderName: null,
        bidCount: 0,
        expiresAtMs: null,
        lotNumber: nextLotNumber,
        createdAt: Date.now()
      });
      setNewTitle('');
      setNewDesc('');
      setNewBasePrice('5');
      setNewImage('');
    } finally {
      setUploadingItem(false);
    }
  };

  const loadDemoItems = async () => {
    if (!isAdmin) return;
    let n = nextLotNumber;
    for (const item of DEMO_ITEMS) {
      await addDoc(collection(db, 'items'), {
        ...item,
        currentBid: item.basePrice,
        status: 'draft',
        highestBidderName: null,
        bidCount: 0,
        expiresAtMs: null,
        lotNumber: n++,
        createdAt: Date.now() + Math.random()
      });
    }
  };

  // --- CARICAMENTO MULTIPLO FOTO ---
  const handleBatchSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = ''; // permette di riselezionare gli stessi file
    if (files.length === 0) return;
    setBatchReading(true);
    const added = [];
    // Una foto alla volta: sui telefoni comprimerle tutte insieme può bloccare il browser
    for (let i = 0; i < files.length; i++) {
      setBatchProgress(`Preparo foto ${i + 1} di ${files.length}...`);
      try {
        const dataUrl = await compressImage(files[i]);
        uploadCounterRef.current += 1;
        added.push({
          key: `${Date.now()}_${uploadCounterRef.current}`,
          dataUrl,
          fileName: files[i].name || '',
          uploadIndex: uploadCounterRef.current,
          title: '',
          basePrice: batchBasePrice
        });
      } catch {
        // foto illeggibile: la salto
      }
    }
    setBatchPhotos((prev) => [...prev, ...added]);
    setBatchProgress('');
    setBatchReading(false);
  };

  const sortBatchByUpload = () =>
    setBatchPhotos((prev) => [...prev].sort((a, b) => a.uploadIndex - b.uploadIndex));

  const sortBatchByFileNumber = () =>
    setBatchPhotos((prev) => [...prev].sort((a, b) => naturalCompare(a.fileName, b.fileName)));

  const moveBatchPhoto = (index, dir) => {
    setBatchPhotos((prev) => {
      const j = index + dir;
      if (j < 0 || j >= prev.length) return prev;
      const list = [...prev];
      [list[index], list[j]] = [list[j], list[index]];
      return list;
    });
  };

  const updateBatchPhoto = (key, field, value) =>
    setBatchPhotos((prev) => prev.map((p) => (p.key === key ? { ...p, [field]: value } : p)));

  const removeBatchPhoto = (key) => setBatchPhotos((prev) => prev.filter((p) => p.key !== key));

  const applyBasePriceToAll = () =>
    setBatchPhotos((prev) => prev.map((p) => ({ ...p, basePrice: batchBasePrice })));

  const saveBatchPhotos = async () => {
    if (!isAdmin || batchPhotos.length === 0) return;
    setBatchSaving(true);
    const startNumber = nextLotNumber;
    const now = Date.now();
    try {
      for (let i = 0; i < batchPhotos.length; i++) {
        const p = batchPhotos[i];
        const lot = startNumber + i;
        const base = Math.max(1, Number(p.basePrice) || Number(batchBasePrice) || 1);
        setBatchProgress(`Salvo regalo ${i + 1} di ${batchPhotos.length}...`);
        await addDoc(collection(db, 'items'), {
          title: p.title.trim() || `Lotto N° ${lot}`,
          description: '',
          basePrice: base,
          currentBid: base,
          imageUrl: p.dataUrl,
          status: 'draft',
          highestBidderName: null,
          bidCount: 0,
          expiresAtMs: null,
          lotNumber: lot,
          createdAt: now + i // mantiene l'ordine anche in "ordine di caricamento"
        });
      }
      setBatchPhotos([]);
    } catch (err) {
      showAlert('Alcune foto non sono state salvate. Controlla la connessione e riprova.\n\n' + (err.message || ''), { title: 'Salvataggio non riuscito', tone: 'error' });
    } finally {
      setBatchProgress('');
      setBatchSaving(false);
    }
  };

  // --- ORDINAMENTO LISTA REGALI IN ATTESA ---
  // Sposta un regalo su/giù scambiando i numeri di lotto
  const moveDraftItem = async (index, dir) => {
    if (!isAdmin) return;
    const current = [...draftItemsSorted];
    const j = index + dir;
    if (j < 0 || j >= current.length) return;
    const reordered = [...current];
    [reordered[index], reordered[j]] = [reordered[j], reordered[index]];

    // Riuso i numeri già presenti (in ordine crescente), aggiungendo quelli mancanti
    const nums = current
      .map((it) => it.lotNumber)
      .filter((n) => typeof n === 'number')
      .sort((a, b) => a - b);
    let extra = nextLotNumber;
    while (nums.length < reordered.length) nums.push(extra++);

    const batch = writeBatch(db);
    reordered.forEach((it, k) => {
      if (it.lotNumber !== nums[k]) batch.update(doc(db, 'items', it.id), { lotNumber: nums[k] });
    });
    await batch.commit();
  };

  const editLotNumber = async (item) => {
    if (!isAdmin) return;
    const answer = await showPrompt(`Scrivi il nuovo numero per "${item.title}".`, {
      title: 'Numero di lotto',
      defaultValue: item.lotNumber ?? '',
      inputType: 'number',
      confirmLabel: 'Salva'
    });
    if (answer === null) return;
    const n = parseInt(answer, 10);
    if (isNaN(n) || n < 1) {
      showAlert('Inserisci un numero valido (1, 2, 3...)', { title: 'Numero non valido', tone: 'warning' });
      return;
    }
    const clash = items.find((it) => it.id !== item.id && it.lotNumber === n);
    if (clash) {
      const ok = await showConfirm(
        `Il numero ${n} è già usato da "${clash.title}". Vuoi scambiare i due numeri?`,
        { title: 'Numero già usato', tone: 'warning', confirmLabel: 'Scambia' }
      );
      if (!ok) return;
      const batch = writeBatch(db);
      batch.update(doc(db, 'items', clash.id), { lotNumber: item.lotNumber ?? null });
      batch.update(doc(db, 'items', item.id), { lotNumber: n });
      await batch.commit();
      return;
    }
    await updateDoc(doc(db, 'items', item.id), { lotNumber: n });
  };

  const startAuctionForItem = async (item) => {
    if (!isAdmin) return;
    if (activeItem) {
      showAlert("C'è già un regalo in asta. Aspetta che finisca o chiudilo dalla Cabina di Regia.", { title: 'Asta in corso', tone: 'warning' });
      return;
    }
    await updateDoc(doc(db, 'items', item.id), {
      status: 'active',
      currentBid: item.basePrice,
      highestBidderName: null,
      bidCount: 0,
      expiresAtMs: null
    });
    await addDoc(collection(db, 'messages'), {
      type: 'system',
      text: `🔔 NUOVO ARTICOLO IN ASTA: "${item.title}" (Base d'asta: ${item.basePrice}€). Fate la prima offerta!`,
      senderName: 'Battitore',
      createdAtMs: Date.now()
    });
    setActiveTab('live');
  };

  const forceAssignOrUnsold = async (item) => {
    if (!isAdmin) return;
    if (item.highestBidderName) {
      await updateDoc(doc(db, 'items', item.id), {
        status: 'sold',
        soldAtMs: Date.now()
      });
      await addDoc(collection(db, 'messages'), {
        type: 'win',
        text: `🎉 AGGIUDICATO! "${item.title}" va a ${item.highestBidderName} per ${item.currentBid}€!`,
        senderName: 'Battitore',
        createdAtMs: Date.now()
      });
    } else {
      await updateDoc(doc(db, 'items', item.id), {
        status: 'draft',
        expiresAtMs: null
      });
    }
  };

  const putBackToDraft = async (item) => {
    if (!isAdmin) return;
    await updateDoc(doc(db, 'items', item.id), {
      status: 'draft',
      currentBid: item.basePrice,
      highestBidderName: null,
      bidCount: 0,
      expiresAtMs: null
    });
  };

  const deleteItem = async (id) => {
    if (!isAdmin) return;
    await deleteDoc(doc(db, 'items', id));
  };

  const updateTimerDuration = async (sec) => {
    if (!isAdmin) return;
    await updateDoc(doc(db, 'config', 'main'), { timerSeconds: sec });
  };

  const handleAddCoAdmin = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    const clean = coAdminEmailInput.trim().toLowerCase();
    if (!clean || !clean.includes('@')) return;
    const currentList = Array.isArray(auctionConfig.allowedAdminEmails)
      ? auctionConfig.allowedAdminEmails
      : [];
    if (!currentList.includes(clean)) {
      await updateDoc(doc(db, 'config', 'main'), {
        allowedAdminEmails: [...currentList, clean]
      });
    }
    setCoAdminEmailInput('');
  };

  const handleRemoveCoAdmin = async (emailToRemove) => {
    if (!isAdmin) return;
    if (emailToRemove === (user?.email || '').toLowerCase()) {
      showAlert('Non puoi rimuovere te stesso mentre sei collegato.', { title: 'Operazione non possibile', tone: 'warning' });
      return;
    }
    if (emailToRemove === (auctionConfig.adminEmail || '').toLowerCase()) {
      showAlert("L'amministratore principale non può essere rimosso.", { title: 'Operazione non possibile', tone: 'warning' });
      return;
    }
    const okRemove = await showConfirm(`${emailToRemove} non potrà più entrare nella Cabina di Regia.`, {
      title: 'Togliere i permessi?',
      tone: 'danger',
      confirmLabel: 'Togli permessi'
    });
    if (!okRemove) return;
    const currentList = Array.isArray(auctionConfig.allowedAdminEmails)
      ? auctionConfig.allowedAdminEmails
      : [];
    await updateDoc(doc(db, 'config', 'main'), {
      allowedAdminEmails: currentList.filter((em) => em !== emailToRemove)
    });
  };

  // --- SVUOTA CHAT (SOLO ADMIN) ---
  const handleClearChat = async () => {
    if (!isAdmin || clearingChat) return;
    const ok = await showConfirm(
      'I messaggi verranno cancellati per tutti i partecipanti. Regali, offerte e riepilogo restano come sono.',
      { title: 'Svuotare la chat?', tone: 'danger', confirmLabel: 'Svuota chat' }
    );
    if (!ok) return;
    setClearingChat(true);
    try {
      await deleteWholeCollection('messages');
      await addDoc(collection(db, 'messages'), {
        type: 'system',
        text: '🧹 La chat è stata svuotata dal Battitore.',
        senderName: 'Battitore',
        createdAtMs: Date.now()
      });
    } catch (err) {
      showAlert('Non sono riuscito a svuotare la chat. Riprova tra poco.\n\n' + (err.message || ''), { title: 'Errore', tone: 'error' });
    } finally {
      setClearingChat(false);
    }
  };

  const handleResetTestSession = async () => {
    if (!isAdmin) return;
    const ok = await showConfirm(
      'Cancello tutti i messaggi e riporto tutti i regali nascosti, senza offerte. Da usare dopo le prove.',
      { title: 'Azzerare le prove?', tone: 'danger', confirmLabel: 'Azzera tutto' }
    );
    if (!ok) return;
    await deleteWholeCollection('messages');
    for (let i = 0; i < items.length; i += 400) {
      const batch = writeBatch(db);
      items.slice(i, i + 400).forEach((it) =>
        batch.update(doc(db, 'items', it.id), {
          status: 'draft',
          currentBid: it.basePrice,
          highestBidderName: null,
          bidCount: 0,
          expiresAtMs: null
        })
      );
      await batch.commit();
    }
    showAlert('Tutti i regali sono tornati nascosti e la chat è pulita.', { title: 'Prove azzerate', tone: 'success' });
  };

  // --- CONDIVISIONE WHATSAPP ---
  const shareInviteWhatsApp = () => {
    const url = window.location.href;
    const text = `🎄 *ASTA DI NATALE DI BENEFICENZA* 🎁\n\nEntra subito nella nostra stanza live! Non serve registrarsi: tocca il link, scrivi il tuo nome e partecipa insieme a noi:\n👉 ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  // Calcoli Riepilogo Beneficenza
  const totalRaised = soldItems.reduce((sum, i) => sum + Number(i.currentBid || 0), 0);
  const winnersSummary = soldItems.reduce((acc, item) => {
    const w = item.highestBidderName || 'Sconosciuto';
    if (!acc[w]) acc[w] = { items: [], total: 0 };
    acc[w].items.push({ title: item.title, price: item.currentBid });
    acc[w].total += Number(item.currentBid || 0);
    return acc;
  }, {});

  const shareSummaryWhatsApp = () => {
    let report = `🎄 *RIEPILOGO ASTA DI NATALE* 🎁\n❤️ *Totale raccolto in beneficenza: ${totalRaised}€*\n\n`;
    Object.entries(winnersSummary).forEach(([person, data]) => {
      const list = data.items.map((x) => `${x.title} (${x.price}€)`).join(', ');
      report += `👤 *${person}*: ${data.total}€ — _${list}_\n`;
    });
    report += `\nGrazie di cuore a tutti i partecipanti! ❤️`;
    window.open(`https://wa.me/?text=${encodeURIComponent(report)}`, '_blank');
  };

  // ============================================================================
  // SCHERMATA D'INGRESSO SUPER SEMPLIFICATA (ADATTA ANCHE A PERSONE ANZIANE)
  // ============================================================================
  if (!hasJoined) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-red-900 via-red-800 to-emerald-950 flex flex-col items-center justify-center p-5 text-white relative">
        {/* Bottone discreto in alto a destra solo per l'Amministratore */}
        <button
          onClick={() => setShowAdminModal(true)}
          className="absolute top-4 right-4 flex items-center gap-1.5 bg-black/25 hover:bg-black/40 text-white/80 text-xs px-3 py-2 rounded-full border border-white/15"
        >
          <Lock className="w-3.5 h-3.5" />
          Battitore
        </button>

        <div className="w-full max-w-md bg-white text-slate-900 rounded-3xl shadow-2xl p-7 text-center border-4 border-amber-300">
          <div className="w-20 h-20 mx-auto bg-red-100 text-red-700 rounded-full flex items-center justify-center mb-4 shadow-inner">
            <Gift className="w-11 h-11" />
          </div>
          <h1 className="text-3xl font-extrabold text-red-800 tracking-tight">
            Asta di Natale 🎄
          </h1>
          <p className="text-slate-600 mt-2 text-base font-medium">
             Tutto il ricavato sarà devoluto in beneficenza ❤️
          </p>

          <form onSubmit={handleGuestJoin} className="mt-6 space-y-4 text-left">
            <div>
              <label className="block text-lg font-bold text-slate-800 mb-2">
                Come ti chiami?
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="Es. Zia Maria, Marco..."
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full text-xl px-4 py-4 rounded-2xl border-2 border-slate-300 focus:border-emerald-600 focus:outline-none bg-slate-50 font-semibold"
              />
            </div>

            <button
              type="submit"
              className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold text-xl shadow-lg shadow-emerald-700/30 transition cursor-pointer"
            >
              ENTRA NELL'ASTA 🎁
            </button>
          </form>

          <p className="text-xs text-slate-400 mt-5">
            Nessuna registrazione richiesta • Ingresso immediato
          </p>
        </div>

        {showAdminModal && (
          <AdminModal
            auctionConfig={auctionConfig}
            adminEmailInput={adminEmailInput}
            setAdminEmailInput={setAdminEmailInput}
            adminPassInput={adminPassInput}
            setAdminPassInput={setAdminPassInput}
            adminAuthError={adminAuthError}
            adminAuthLoading={adminAuthLoading}
            onSubmit={handleAdminEmailSubmit}
            onGoogle={handleAdminGoogleLogin}
            onClose={() => setShowAdminModal(false)}
          />
        )}
        <AppDialog dialog={dialog} onClose={closeDialog} />
        <AppToast toast={toast} />
      </div>
    );
  }

  // Percentuale barra dei 5 secondi
  const totalTimerMs = Number(auctionConfig.timerSeconds || 5) * 1000;
  const progressPct =
    remainingMs !== null ? Math.max(0, Math.min(100, (remainingMs / totalTimerMs) * 100)) : 100;
  const displaySeconds = remainingMs !== null ? (remainingMs / 1000).toFixed(1) : null;

  return (
    <div className="h-[100dvh] max-w-lg mx-auto bg-slate-100 flex flex-col shadow-2xl overflow-hidden relative">
      {/* HEADER NATALIZIO */}
      <header className="bg-gradient-to-r from-red-800 via-red-700 to-red-800 text-white px-3.5 py-2.5 shadow-md shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🎄</span>
            <div>
              <h1 className="font-extrabold text-base leading-tight">Asta di Natale</h1>
              <p className="text-[11px] text-amber-200 font-semibold flex items-center gap-1">
                <Heart className="w-3 h-3 fill-amber-300 text-amber-300" />
                Raccolti: {totalRaised}€ • Ciao {guestName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowParticipants(true)}
              title="Partecipanti"
              className="bg-white/10 hover:bg-white/20 px-2 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 relative"
            >
              <Users className="w-4 h-4" />
              {onlineCount}
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-red-700" />
            </button>
            <button
              onClick={shareInviteWhatsApp}
              title="Invita su WhatsApp"
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shadow"
            >
              <Share2 className="w-3.5 h-3.5" />
              Invita
            </button>

            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
              title="Suoni"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={() => (isAdmin ? setActiveTab('regia') : setShowAdminModal(true))}
              className={`p-2 rounded-xl ${
                isAdmin ? 'bg-amber-400 text-red-950 font-bold' : 'bg-white/10 hover:bg-white/20'
              }`}
              title="Accesso Battitore / Regia"
            >
              {isAdmin ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* BARRA SCHEDE */}
        <div className="grid grid-cols-2 gap-1.5 mt-2.5 bg-black/20 p-1 rounded-xl text-xs font-bold">
          <button
            onClick={() => setActiveTab('live')}
            className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
              activeTab === 'live' ? 'bg-white text-red-800 shadow' : 'text-white/85'
            }`}
          >
            <Gavel className="w-3.5 h-3.5" />
            Asta & Chat Live
          </button>
          <button
            onClick={() => setActiveTab('riepilogo')}
            className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
              activeTab === 'riepilogo' ? 'bg-white text-red-800 shadow' : 'text-white/85'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Riepilogo ({soldItems.length})
          </button>
        </div>

        {isAdmin && (
          <button
            onClick={() => setActiveTab(activeTab === 'regia' ? 'live' : 'regia')}
            className={`mt-1.5 w-full py-1.5 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 ${
              activeTab === 'regia'
                ? 'bg-amber-300 text-red-950'
                : 'bg-amber-500/25 text-amber-200 border border-amber-300/30'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            {activeTab === 'regia' ? 'Torna alla Stanza Live' : `Cabina di Regia (${draftItems.length} regali nascosti)`}
          </button>
        )}
      </header>

      {/* ===================================================================== */}
      {/* TAB 1: STANZA LIVE (ARTICOLO IN VENDITA + PUNTATE + CHAT WHATSAPP)   */}
      {/* ===================================================================== */}
      {activeTab === 'live' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* ZONA FISSA ARTICOLO IN ASTA */}
          <div className="bg-white border-b border-slate-200 p-3 shrink-0 shadow-sm">
            {activeItem ? (
              <div>
                <div className="flex gap-3 items-center">
                  <img
                    src={activeItem.imageUrl}
                    alt={activeItem.title}
                    className="w-24 h-24 rounded-2xl object-cover border-2 border-amber-300 shadow shrink-0 bg-slate-100"
                  />
                  <div className="flex-1 min-w-0">
                    <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                      🔴 In Asta Ora
                    </span>
                    {typeof activeItem.lotNumber === 'number' && (
                      <span className="inline-block ml-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-800 text-white">
                        Lotto N° {activeItem.lotNumber}
                      </span>
                    )}
                    <h2 className="font-extrabold text-slate-900 text-base leading-snug truncate mt-0.5">
                      {activeItem.title}
                    </h2>
                    {activeItem.description && (
                      <p className="text-xs text-slate-500 line-clamp-1">{activeItem.description}</p>
                    )}

                    <div className="mt-1.5 flex items-baseline justify-between bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-bold block">
                          {activeItem.highestBidderName ? 'Offerta Attuale' : "Base d'asta"}
                        </span>
                        <span className="text-2xl font-black text-emerald-700">
                          {activeItem.currentBid}€
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] uppercase text-slate-400 font-bold block">
                          In testa
                        </span>
                        <span className="text-sm font-extrabold text-slate-800 truncate block max-w-[120px]">
                          {activeItem.highestBidderName || 'Nessuno'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* TIMER 5 SECONDI AL CARDIOPALMA */}
                {remainingMs !== null ? (
                  <div className="mt-2.5">
                    <div className="flex justify-between items-center text-xs font-extrabold mb-1">
                      <span className="text-red-600 flex items-center gap-1 animate-pulse">
                        <Clock className="w-3.5 h-3.5" />
                        ULTIMI SECONDI PER RILANCIARE!
                      </span>
                      <span className="text-base font-black text-red-700 tabular-nums">
                        {displaySeconds}s
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-75 ${
                          remainingMs < 2200 ? 'bg-red-600' : 'bg-amber-500'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 text-center text-xs font-bold text-amber-700 bg-amber-50 py-1.5 rounded-xl border border-amber-200">
                    ⏳ Fai la prima puntata per far scattare il conto alla rovescia di {auctionConfig.timerSeconds || 5} secondi!
                  </div>
                )}

                {/* BOTTONI GRANDI DI PUNTATA RAPIDA (FACILI PER TUTTI) */}
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {!activeItem.highestBidderName ? (
                    <button
                      disabled={biddingBusy}
                      onClick={() => placeBid(activeItem.basePrice, true)}
                      className="col-span-3 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-black text-base shadow-md cursor-pointer"
                    >
                      OFFRI BASE D'ASTA ({activeItem.basePrice}€) 🙋‍♂️
                    </button>
                  ) : (
                    <>
                      {[1, 2, 5].map((inc) => (
                        <button
                          key={inc}
                          disabled={biddingBusy}
                          onClick={() => placeBid(inc, false)}
                          className="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-base shadow-md flex flex-col items-center justify-center leading-tight cursor-pointer"
                        >
                          <span>+{inc}€</span>
                          <span className="text-[11px] font-semibold text-emerald-100">
                            ({Number(activeItem.currentBid) + inc}€)
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>

                {/* OFFERTA LIBERA OPZIONALE */}
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="number"
                    min={
                      activeItem.highestBidderName
                        ? Number(activeItem.currentBid) + 1
                        : Number(activeItem.basePrice)
                    }
                    placeholder="Oppure scrivi importo €..."
                    value={customBid}
                    onChange={(e) => setCustomBid(e.target.value)}
                    className="flex-1 text-sm px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 font-semibold"
                  />
                  <button
                    disabled={!customBid || biddingBusy}
                    onClick={() => placeBid(Number(customBid), true)}
                    className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-slate-950 font-extrabold text-xs"
                  >
                    Rilancia
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-5 text-center">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-red-50 text-red-700 mb-2">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h3 className="font-extrabold text-slate-800 text-base">
                  In attesa del prossimo regalo... 🎁
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Il battitore sta per mettere in vendita il prossimo articolo! Intanto puoi chiacchierare qui sotto.
                </p>
              </div>
            )}
          </div>

          {/* CHAT STILE WHATSAPP */}
          <div
            className="flex-1 overflow-y-auto p-3 space-y-2"
            style={{ backgroundColor: '#efeae2' }}
          >
            {isAdmin && messages.length > 0 && (
              <div className="flex justify-center">
                <button
                  onClick={handleClearChat}
                  disabled={clearingChat}
                  className="text-[11px] font-extrabold bg-white/90 hover:bg-white border border-red-200 text-red-700 px-3 py-1 rounded-full shadow-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  {clearingChat ? 'Svuoto la chat...' : 'Svuota chat (solo Battitore)'}
                </button>
              </div>
            )}

            {messages.length === 0 && (
              <div className="text-center text-xs text-slate-500 bg-white/80 rounded-xl py-2 px-3 mx-auto max-w-xs shadow-sm">
                👋 Benvenuti nella chat dell'Asta di Natale! Scrivete pure qui sotto.
              </div>
            )}

            {messages.map((m) => {
              if (m.type === 'win') {
                return (
                  <div
                    key={m.id}
                    className="bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-200 border-2 border-amber-400 text-amber-950 rounded-2xl p-2.5 text-center font-extrabold text-xs shadow-sm"
                  >
                    {m.text}
                  </div>
                );
              }
              if (m.type === 'bid') {
                return (
                  <div
                    key={m.id}
                    className="bg-emerald-100 border border-emerald-300 text-emerald-950 rounded-xl py-1.5 px-3 text-center font-bold text-xs shadow-xs mx-4"
                  >
                    {m.text}
                  </div>
                );
              }
              if (m.type === 'system') {
                return (
                  <div
                    key={m.id}
                    className="bg-red-100 border border-red-200 text-red-900 rounded-xl py-1.5 px-3 text-center font-bold text-xs mx-2"
                  >
                    {m.text}
                  </div>
                );
              }

              const isMe = m.senderUid ? m.senderUid === user?.uid : m.senderName === guestName;
              const mentionsMe =
                !isMe &&
                Array.isArray(m.mentions) &&
                (m.mentions.includes((guestName || '').toLowerCase()) || m.mentions.includes(EVERYONE_TAG));
              return (
                <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-3 py-1.5 shadow-xs text-sm ${
                      isMe
                        ? 'bg-[#d9fdd3] text-slate-900 rounded-tr-none'
                        : mentionsMe
                        ? 'bg-amber-50 text-slate-900 rounded-tl-none ring-2 ring-amber-300'
                        : 'bg-white text-slate-900 rounded-tl-none'
                    }`}
                  >
                    {!isMe && (
                      <div className="text-[11px] font-extrabold text-red-700 flex items-center gap-1">
                        {m.senderName}
                        {m.isAdminSender && (
                          <span className="bg-red-700 text-white text-[9px] px-1.5 rounded-full">
                            Battitore
                          </span>
                        )}
                      </div>
                    )}
                    <p className="leading-snug break-words">{renderWithMentions(m.text)}</p>
                  </div>
                </div>
              );
            })}
            <div ref={chatBottomRef} />
          </div>

          {/* BARRA SCRITTURA MESSAGGIO */}
          {mentionSuggestions.length > 0 && (
            <div className="bg-white border-t border-slate-200 shadow-[0_-6px_16px_rgba(0,0,0,0.08)] max-h-56 overflow-y-auto shrink-0 app-slide-down">
              {mentionSuggestions.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertMention(p.name)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 text-left cursor-pointer"
                >
                  <Avatar name={p.everyone ? '👥' : p.name} online={p.online} everyone={p.everyone} />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 truncate">
                      {p.everyone ? '@tutti' : p.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.everyone ? 'Avvisa tutti i partecipanti' : p.online ? 'Collegato ora' : `Visto ${timeAgo(p.lastSeenMs)}`}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={handleSendMessage}
            className="bg-slate-100 p-2 border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const sep = chatText && !chatText.endsWith(' ') ? ' ' : '';
                const next = chatText + sep + '@';
                setChatText(next);
                setMentionQuery({ start: next.length - 1, end: next.length, text: '' });
                setTimeout(() => chatInputRef.current?.focus(), 30);
              }}
              title="Menziona qualcuno"
              className="w-10 h-10 rounded-full bg-white border border-slate-300 text-slate-600 hover:text-emerald-700 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <AtSign className="w-4 h-4" />
            </button>
            <input
              ref={chatInputRef}
              type="text"
              placeholder="Scrivi un messaggio... (@ per menzionare)"
              value={chatText}
              onChange={handleChatChange}
              onBlur={() => setTimeout(() => setMentionQuery(null), 150)}
              className="flex-1 min-w-0 bg-white rounded-full px-4 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: RIEPILOGO BENEFICENZA (CHI HA COMPRATO COSA & TOTALE)          */}
      {/* ===================================================================== */}
      {activeTab === 'riepilogo' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 text-white rounded-3xl p-5 text-center shadow-lg">
            <Heart className="w-9 h-9 mx-auto text-amber-300 fill-amber-300 mb-1" />
            <p className="text-xs uppercase tracking-wider text-emerald-200 font-bold">
              Totale Devoluto in Beneficenza
            </p>
            <p className="text-5xl font-black mt-1">{totalRaised}€</p>
            <p className="text-xs text-emerald-100 mt-1">
              {soldItems.length} regali aggiudicati finora
            </p>

            {soldItems.length > 0 && (
              <button
                onClick={shareSummaryWhatsApp}
                className="mt-4 inline-flex items-center gap-2 bg-white text-emerald-900 font-extrabold text-xs px-4 py-2.5 rounded-full shadow cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                Invia Riepilogo su WhatsApp
              </button>
            )}
          </div>

          <div>
            <h3 className="font-extrabold text-slate-800 text-sm mb-2 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-red-700" />
              Totale per Partecipante
            </h3>

            {Object.keys(winnersSummary).length === 0 ? (
              <div className="bg-white rounded-2xl p-6 text-center text-sm text-slate-500 border border-slate-200">
                Nessun articolo ancora aggiudicato. Appena scadrà la prima asta comparirà qui il riepilogo completo!
              </div>
            ) : (
              <div className="space-y-2.5">
                {Object.entries(winnersSummary).map(([person, data]) => (
                  <div
                    key={person}
                    className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-200"
                  >
                    <div className="flex justify-between items-center border-b border-slate-100 pb-2 mb-2">
                      <span className="font-extrabold text-slate-900 text-base">👤 {person}</span>
                      <span className="bg-emerald-100 text-emerald-800 font-black px-3 py-1 rounded-full text-sm">
                        Totale: {data.total}€
                      </span>
                    </div>
                    <ul className="space-y-1 text-xs text-slate-600">
                      {data.items.map((it, idx) => (
                        <li key={idx} className="flex justify-between">
                          <span>🎁 {it.title}</span>
                          <span className="font-bold text-slate-800">{it.price}€</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: CABINA DI REGIA PRIVATA (VISIBILE SOLO AGLI AMMINISTRATORI)    */}
      {/* ===================================================================== */}
      {activeTab === 'regia' && isAdmin && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-amber-950">
                  🔒 Cabina di Regia Protetta
                </p>
                <p className="text-[11px] text-amber-800 truncate">
                  Collegato come: {user?.email || auctionConfig.adminEmail}
                </p>
              </div>
              <button
                onClick={handleAdminLogout}
                className="text-xs bg-white border border-amber-300 px-2.5 py-1.5 rounded-xl font-bold text-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Esci
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={handleClearChat}
                disabled={clearingChat}
                title="Cancella tutti i messaggi della chat per tutti"
                className="text-xs bg-white hover:bg-red-50 border border-red-300 px-2.5 py-2 rounded-xl font-extrabold text-red-700 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Eraser className="w-3.5 h-3.5" />
                {clearingChat ? 'Svuoto...' : `Svuota Chat (${messages.length})`}
              </button>
              <button
                onClick={handleResetTestSession}
                title="Pulisci chat e riporta i regali nascosti dopo le prove"
                className="text-xs bg-amber-200/80 hover:bg-amber-300 px-2.5 py-2 rounded-xl font-extrabold text-amber-950 flex items-center justify-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Azzera Prove
              </button>
            </div>
          </div>

          {/* GESTIONE AMMINISTRATORI / NOMINA UN ALTRO BATTITORE */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs space-y-2.5">
            <label className="block text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-emerald-600" />
              Nomina un altro Amministratore / Battitore
            </label>
            <p className="text-[11px] text-slate-500 leading-snug">
              Inserisci l'email della persona che gestirà l'asta: potrà cliccare sul lucchetto 🔒 ed entrare con la sua email (scegliendo la sua password al primo accesso o usando Google).
            </p>
            <form onSubmit={handleAddCoAdmin} className="flex gap-1.5">
              <input
                type="email"
                required
                placeholder="email.battitore@gmail.com"
                value={coAdminEmailInput}
                onChange={(e) => setCoAdminEmailInput(e.target.value)}
                className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-300"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer"
              >
                Autorizza
              </button>
            </form>

            {Array.isArray(auctionConfig.allowedAdminEmails) &&
              auctionConfig.allowedAdminEmails.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {auctionConfig.allowedAdminEmails.map((em) => (
                    <span
                      key={em}
                      className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold px-2.5 py-1 rounded-full"
                    >
                      {em === (auctionConfig.adminEmail || '').toLowerCase() && (
                        <Crown className="w-3 h-3 text-amber-500" title="Amministratore principale" />
                      )}
                      {em}
                      {em !== (user?.email || '').toLowerCase() &&
                        em !== (auctionConfig.adminEmail || '').toLowerCase() && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCoAdmin(em)}
                          className="text-red-500 hover:text-red-700 font-black cursor-pointer"
                          title="Rimuovi permesso"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
          </div>

          {/* SELETTORE DURATA TIMER */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs">
            <label className="block text-xs font-extrabold text-slate-700 mb-2">
              ⏱️ Durata Conto alla Rovescia dopo ogni puntata:
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[5, 8, 10].map((sec) => (
                <button
                  key={sec}
                  onClick={() => updateTimerDuration(sec)}
                  className={`py-2 rounded-xl text-xs font-extrabold border ${
                    Number(auctionConfig.timerSeconds || 5) === sec
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {sec} Secondi {sec === 5 && '(Classico)'}
                </button>
              ))}
            </div>
          </div>

          {/* CONTROLLO ARTICOLO ATTUALMENTE IN ASTA */}
          {activeItem && (
            <div className="bg-red-50 border-2 border-red-400 rounded-2xl p-3.5">
              <p className="text-xs font-extrabold text-red-800 uppercase">
                🔴 Articolo attualmente sul palco
              </p>
              <p className="font-bold text-slate-900 mt-0.5">
                {activeItem.title} — {activeItem.currentBid}€ ({activeItem.highestBidderName || 'Nessuna offerta'})
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  onClick={() => forceAssignOrUnsold(activeItem)}
                  className="flex-1 py-2 rounded-xl bg-red-700 text-white text-xs font-extrabold"
                >
                  {activeItem.highestBidderName
                    ? 'Assegna Subito al Vincitore'
                    : 'Ritira e Rimetti Nascosto'}
                </button>
              </div>
            </div>
          )}

          {/* CARICAMENTO MULTIPLO: TANTE FOTO IN UNA VOLTA */}
          <div className="bg-white rounded-2xl p-4 border-2 border-emerald-300 shadow-xs space-y-3">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
              <Images className="w-4 h-4 text-emerald-600" />
              Carica Tante Foto Insieme
            </h3>
            <p className="text-[11px] text-slate-500 leading-snug">
              Seleziona tutte le foto dalla galleria: ogni foto diventa un regalo nascosto con il suo
              numero di lotto. Prima di salvare puoi riordinarle, dare un nome e cambiare la base d'asta.
            </p>

            <div className="flex gap-2 items-end">
              <div className="w-1/3">
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Base (€)</label>
                <input
                  type="number"
                  min="1"
                  value={batchBasePrice}
                  onChange={(e) => setBatchBasePrice(e.target.value)}
                  className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>
              <label
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border-2 border-dashed border-emerald-500 bg-emerald-50 text-emerald-800 text-xs font-extrabold cursor-pointer ${
                  batchReading || batchSaving ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <Images className="w-4 h-4" />
                {batchPhotos.length > 0 ? 'Aggiungi altre foto' : 'Scegli più foto'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleBatchSelect}
                  className="hidden"
                />
              </label>
            </div>

            {batchProgress && (
              <p className="text-xs font-bold text-emerald-700 animate-pulse">{batchProgress}</p>
            )}

            {batchPhotos.length > 0 && (
              <>
                <div className="flex flex-wrap gap-1.5 items-center">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Ordina:</span>
                  <button
                    type="button"
                    onClick={sortBatchByUpload}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-full border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                  >
                    Ordine di caricamento
                  </button>
                  <button
                    type="button"
                    onClick={sortBatchByFileNumber}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-full border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                  >
                    Per numero (nome foto)
                  </button>
                  <button
                    type="button"
                    onClick={applyBasePriceToAll}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-full border border-emerald-300 bg-emerald-50 text-emerald-800 cursor-pointer"
                  >
                    Base {batchBasePrice || 1}€ a tutte
                  </button>
                </div>

                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
                  {batchPhotos.map((p, idx) => (
                    <div
                      key={p.key}
                      className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={p.dataUrl}
                          alt={p.fileName}
                          className="w-14 h-14 rounded-lg object-cover"
                        />
                        <span className="absolute -top-1.5 -left-1.5 bg-slate-800 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                          N°{nextLotNumber + idx}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <input
                          type="text"
                          placeholder={`Lotto N° ${nextLotNumber + idx}`}
                          value={p.title}
                          onChange={(e) => updateBatchPhoto(p.key, 'title', e.target.value)}
                          className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-300"
                        />
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="1"
                            value={p.basePrice}
                            onChange={(e) => updateBatchPhoto(p.key, 'basePrice', e.target.value)}
                            className="w-16 text-xs px-2 py-1 rounded-lg border border-slate-300 font-bold"
                          />
                          <span className="text-[11px] text-slate-500">€</span>
                          <span className="text-[10px] text-slate-400 truncate ml-1">{p.fileName}</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveBatchPhoto(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded-md bg-white border border-slate-200 disabled:opacity-30 cursor-pointer"
                          title="Sposta su"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBatchPhoto(idx, 1)}
                          disabled={idx === batchPhotos.length - 1}
                          className="p-1 rounded-md bg-white border border-slate-200 disabled:opacity-30 cursor-pointer"
                          title="Sposta giù"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeBatchPhoto(p.key)}
                        className="p-1.5 text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                        title="Togli questa foto"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBatchPhotos([])}
                    disabled={batchSaving}
                    className="px-3 py-2.5 rounded-xl border border-slate-300 text-slate-600 font-bold text-xs cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={saveBatchPhotos}
                    disabled={batchSaving || batchReading}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-sm shadow cursor-pointer"
                  >
                    {batchSaving
                      ? 'Salvataggio in corso...'
                      : `Salva ${batchPhotos.length} regali (N° ${nextLotNumber}–${nextLotNumber + batchPhotos.length - 1}) 📥`}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* CARICA NUOVO ARTICOLO (NASCOSTO AGLI INVITATI) */}
          <form
            onSubmit={handleAddItem}
            className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-emerald-600" />
                Carica un Solo Regalo (Nascosto)
              </h3>
              {items.length === 0 && (
                <button
                  type="button"
                  onClick={loadDemoItems}
                  className="text-[11px] font-bold text-emerald-700 underline"
                >
                  + Carica 3 regali di prova
                </button>
              )}
            </div>

            <input
              type="text"
              required
              placeholder="Nome del regalo (es. Panettone Artigianale)"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-300"
            />

            <input
              type="text"
              placeholder="Breve descrizione (opzionale)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300"
            />

            <div className="flex gap-2 items-center">
              <div className="w-1/2">
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Base d'asta (€)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={newBasePrice}
                  onChange={(e) => setNewBasePrice(e.target.value)}
                  className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div className="w-1/2">
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Foto Regalo
                </label>
                <label className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl border border-dashed border-emerald-500 bg-emerald-50 text-emerald-800 text-xs font-bold cursor-pointer">
                  <ImageIcon className="w-4 h-4" />
                  {newImage ? 'Foto Pronta ✅' : 'Scatta / Scegli'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {newImage && (
              <img
                src={newImage}
                alt="Anteprima"
                className="w-20 h-20 rounded-xl object-cover border border-slate-300"
              />
            )}

            <button
              type="submit"
              disabled={uploadingItem}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow"
            >
              Salva nella Lista Nascosta 📥
            </button>
          </form>

          {/* LISTA ARTICOLI NASCOSTI PRONTI DA MANDARE IN ASTA */}
          <div>
            <h3 className="font-extrabold text-slate-800 text-sm mb-2">
              🎁 Regali in Attesa (Visibili SOLO agli amministratori: {draftItems.length})
            </h3>

            {draftItems.length > 0 && (
              <div className="mb-2 space-y-2">
                <div className="grid grid-cols-2 gap-1 bg-slate-200 p-1 rounded-xl text-[11px] font-extrabold">
                  <button
                    onClick={() => setDraftSort('number')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                      draftSort === 'number' ? 'bg-white text-red-800 shadow' : 'text-slate-600'
                    }`}
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                    Per N° di lotto
                  </button>
                  <button
                    onClick={() => setDraftSort('upload')}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                      draftSort === 'upload' ? 'bg-white text-red-800 shadow' : 'text-slate-600'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Per caricamento
                  </button>
                </div>

                <button
                  onClick={() => startAuctionForItem(draftItemsSorted[0])}
                  disabled={Boolean(activeItem)}
                  className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-40 text-white text-sm font-extrabold flex items-center justify-center gap-1.5 shadow cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  {activeItem
                    ? 'Attendi la fine del regalo in asta'
                    : `Manda in asta il prossimo: ${
                        typeof draftItemsSorted[0]?.lotNumber === 'number'
                          ? `N° ${draftItemsSorted[0].lotNumber} – `
                          : ''
                      }${draftItemsSorted[0]?.title}`}
                </button>

                {draftSort === 'number' && (
                  <p className="text-[11px] text-slate-500">
                    Usa le frecce per cambiare l'ordine di vendita, oppure tocca il numero per scriverlo a mano.
                  </p>
                )}
              </div>
            )}

            {draftItems.length === 0 ? (
              <p className="text-xs text-slate-500 bg-white p-4 rounded-2xl border border-slate-200 text-center">
                Nessun regalo in coda. Carica qui sopra tutte le foto prima di iniziare!
              </p>
            ) : (
              <div className="space-y-2">
                {draftItemsSorted.map((item, idx) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl p-2.5 border border-slate-200 flex items-center gap-2 shadow-xs"
                  >
                    {draftSort === 'number' && (
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          onClick={() => moveDraftItem(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded-md bg-slate-50 border border-slate-200 disabled:opacity-30 cursor-pointer"
                          title="Vendi prima"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveDraftItem(idx, 1)}
                          disabled={idx === draftItemsSorted.length - 1}
                          className="p-1 rounded-md bg-slate-50 border border-slate-200 disabled:opacity-30 cursor-pointer"
                          title="Vendi dopo"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <div className="relative shrink-0">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-14 h-14 rounded-xl object-cover"
                      />
                      <button
                        onClick={() => editLotNumber(item)}
                        title="Cambia numero di lotto"
                        className="absolute -top-1.5 -left-1.5 bg-slate-800 hover:bg-red-700 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full cursor-pointer"
                      >
                        N°{typeof item.lotNumber === 'number' ? item.lotNumber : '?'}
                      </button>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-extrabold text-sm text-slate-900 truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 font-semibold">
                        Base: {item.basePrice}€
                      </p>
                    </div>
                    <button
                      onClick={() => startAuctionForItem(item)}
                      disabled={Boolean(activeItem)}
                      title="Manda in asta"
                      className="px-2.5 py-2 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Asta
                    </button>
                    <button
                      onClick={async () => {
                        const ok = await showConfirm(`"${item.title}" verrà eliminato definitivamente.`, {
                          title: 'Eliminare il regalo?',
                          tone: 'danger',
                          confirmLabel: 'Elimina'
                        });
                        if (ok) deleteItem(item.id);
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                      title="Elimina"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ARTICOLI GIA' VENDUTI (CON POSSIBILITA' DI RIMETTERLI IN CODA) */}
          {soldItems.length > 0 && (
            <div>
              <h3 className="font-extrabold text-slate-800 text-sm mb-2">
                ✅ Già Aggiudicati ({soldItems.length})
              </h3>
              <div className="space-y-1.5">
                {soldItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl p-2.5 border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <div className="truncate pr-2">
                      <span className="font-bold text-slate-800">{item.title}</span>
                      <span className="text-emerald-700 font-extrabold ml-2">
                        {item.currentBid}€ ({item.highestBidderName})
                      </span>
                    </div>
                    <button
                      onClick={() => putBackToDraft(item)}
                      title="Rimetti in asta"
                      className="text-slate-500 hover:text-amber-700 p-1 flex items-center gap-1 shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Ripeti
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODALE ACCESSO / REGISTRAZIONE AMMINISTRATORI */}
      {showAdminModal && (
        <AdminModal
          auctionConfig={auctionConfig}
          adminEmailInput={adminEmailInput}
          setAdminEmailInput={setAdminEmailInput}
          adminPassInput={adminPassInput}
          setAdminPassInput={setAdminPassInput}
          adminAuthError={adminAuthError}
          adminAuthLoading={adminAuthLoading}
          onSubmit={handleAdminEmailSubmit}
          onGoogle={handleAdminGoogleLogin}
          onClose={() => setShowAdminModal(false)}
        />
      )}
      {showParticipants && (
        <ParticipantsSheet
          list={participantsList}
          onlineCount={onlineCount}
          myName={guestName}
          onClose={() => setShowParticipants(false)}
          onMention={(name) => {
            setShowParticipants(false);
            setActiveTab('live');
            setMentionQuery(null);
            setTimeout(() => {
              setChatText((prev) => {
                const sep = prev && !prev.endsWith(' ') ? ' ' : '';
                return `${prev}${sep}@${name} `;
              });
              chatInputRef.current?.focus();
            }, 60);
          }}
        />
      )}
      <AppDialog dialog={dialog} onClose={closeDialog} />
      <AppToast toast={toast} />
    </div>
  );
}

// ============================================================================
// PARTECIPANTI
// ============================================================================
function Avatar({ name, online, everyone }) {
  const palette = ['bg-red-500', 'bg-emerald-500', 'bg-sky-500', 'bg-amber-500', 'bg-violet-500', 'bg-pink-500', 'bg-teal-500'];
  const color = everyone
    ? 'bg-slate-700'
    : palette[[...String(name)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % palette.length];
  const initials = everyone
    ? '👥'
    : String(name)
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('');
  return (
    <div className="relative shrink-0">
      <div className={`w-9 h-9 rounded-full ${color} text-white flex items-center justify-center text-xs font-black`}>
        {initials}
      </div>
      {!everyone && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
            online ? 'bg-emerald-500' : 'bg-slate-300'
          }`}
        />
      )}
    </div>
  );
}

function ParticipantsSheet({ list, onlineCount, myName, onClose, onMention }) {
  const [search, setSearch] = useState('');
  const filtered = list.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const online = filtered.filter((p) => p.online);
  const offline = filtered.filter((p) => !p.online);
  const me = (myName || '').toLowerCase();

  const Row = (p) => (
    <div key={p.name} className="flex items-center gap-3 px-4 py-2.5">
      <Avatar name={p.name} online={p.online} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-extrabold text-slate-900 truncate flex items-center gap-1.5">
          {p.name}
          {p.name.toLowerCase() === me && <span className="text-[10px] text-slate-400 font-bold">(tu)</span>}
          {p.isAdmin && (
            <span className="bg-red-700 text-white text-[9px] px-1.5 py-0.5 rounded-full">Battitore</span>
          )}
        </p>
        <p className="text-[11px] text-slate-500">
          {p.online ? 'Collegato ora' : `Visto ${timeAgo(p.lastSeenMs)}`}
        </p>
      </div>
      {p.name.toLowerCase() !== me && (
        <button
          onClick={() => onMention(p.name)}
          className="text-xs font-extrabold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 rounded-full flex items-center gap-1 cursor-pointer"
        >
          <AtSign className="w-3.5 h-3.5" />
          Menziona
        </button>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center app-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[85dvh] flex flex-col app-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 flex justify-center sm:hidden">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>
        <div className="px-4 pt-3 pb-3 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-red-700" />
                Partecipanti
              </h3>
              <p className="text-xs text-slate-500 font-semibold">
                <span className="text-emerald-600 font-extrabold">{onlineCount} collegati</span> • {list.length} in totale
              </p>
            </div>
            <button onClick={onClose} className="p-2 rounded-full bg-slate-100 text-slate-500 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {list.length > 6 && (
            <input
              type="text"
              placeholder="Cerca un nome..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="mt-3 w-full text-sm px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-emerald-500"
            />
          )}
        </div>
        <div className="overflow-y-auto pb-4">
          {online.length > 0 && (
            <>
              <p className="px-4 pt-3 pb-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                🟢 Collegati ora ({online.length})
              </p>
              {online.map(Row)}
            </>
          )}
          {offline.length > 0 && (
            <>
              <p className="px-4 pt-3 pb-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Non collegati ({offline.length})
              </p>
              {offline.map(Row)}
            </>
          )}
          {filtered.length === 0 && (
            <p className="text-center text-sm text-slate-500 py-8">Nessun partecipante trovato.</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// POPUP IN STILE APP
// ============================================================================
const DIALOG_TONES = {
  info: { Icon: Info, circle: 'bg-sky-100 text-sky-600', button: 'bg-emerald-600 hover:bg-emerald-700' },
  success: { Icon: CheckCircle2, circle: 'bg-emerald-100 text-emerald-600', button: 'bg-emerald-600 hover:bg-emerald-700' },
  warning: { Icon: AlertTriangle, circle: 'bg-amber-100 text-amber-600', button: 'bg-amber-500 hover:bg-amber-600' },
  danger: { Icon: Trash2, circle: 'bg-red-100 text-red-600', button: 'bg-red-600 hover:bg-red-700' },
  error: { Icon: AlertTriangle, circle: 'bg-red-100 text-red-600', button: 'bg-red-600 hover:bg-red-700' }
};

function AppDialog({ dialog, onClose }) {
  const [value, setValue] = useState('');

  useEffect(() => {
    if (dialog?.kind === 'prompt') setValue(String(dialog.defaultValue ?? ''));
  }, [dialog?.id]);

  if (!dialog) return null;

  const tone = DIALOG_TONES[dialog.tone] || DIALOG_TONES.info;
  const { Icon } = tone;
  const isAlert = dialog.kind === 'alert';
  const isPrompt = dialog.kind === 'prompt';
  const cancelValue = isPrompt ? null : false;
  const confirm = () => onClose(isPrompt ? value : true);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-3 bg-black/55 backdrop-blur-[2px] app-fade-in"
      onClick={() => onClose(isAlert ? true : cancelValue)}
    >
      <div
        className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-5 text-center app-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center ${tone.circle}`}>
          <Icon className="w-7 h-7" />
        </div>
        {dialog.title && (
          <h3 className="mt-3 text-lg font-extrabold text-slate-900 leading-tight">{dialog.title}</h3>
        )}
        {dialog.message && (
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed whitespace-pre-line">{dialog.message}</p>
        )}

        {isPrompt && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              confirm();
            }}
          >
            <input
              autoFocus
              type={dialog.inputType || 'text'}
              inputMode={dialog.inputType === 'number' ? 'numeric' : undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="mt-4 w-full text-center text-2xl font-black px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:outline-none bg-slate-50"
            />
          </form>
        )}

        <div className={`mt-5 grid gap-2 ${isAlert ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {!isAlert && (
            <button
              onClick={() => onClose(cancelValue)}
              className="py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-sm cursor-pointer"
            >
              {dialog.cancelLabel || 'Annulla'}
            </button>
          )}
          <button
            autoFocus={!isPrompt}
            onClick={confirm}
            className={`py-3 rounded-2xl text-white font-extrabold text-sm shadow cursor-pointer ${tone.button}`}
          >
            {dialog.confirmLabel || (isAlert ? 'Ho capito' : 'Conferma')}
          </button>
        </div>
      </div>
    </div>
  );
}

function AppToast({ toast }) {
  if (!toast) return null;
  const styles =
    toast.tone === 'success'
      ? 'bg-emerald-600 text-white'
      : toast.tone === 'info'
      ? 'bg-slate-800 text-white'
      : 'bg-red-600 text-white';
  return (
    <div className="fixed top-3 inset-x-0 z-[70] flex justify-center px-3 pointer-events-none">
      <div
        key={toast.id}
        className={`max-w-sm w-full rounded-2xl px-4 py-3 shadow-2xl font-bold text-sm flex items-center gap-2 app-slide-down ${styles}`}
      >
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <span className="leading-snug">{toast.message}</span>
      </div>
    </div>
  );
}

function AdminModal({
  auctionConfig,
  adminEmailInput,
  setAdminEmailInput,
  adminPassInput,
  setAdminPassInput,
  adminAuthError,
  adminAuthLoading,
  onSubmit,
  onGoogle,
  onClose
}) {
  const isFirstAdminSetup = !auctionConfig?.adminUid;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white text-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full bg-slate-100 text-slate-500"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-red-800 font-extrabold text-lg">
          <ShieldCheck className="w-6 h-6" />
          {isFirstAdminSetup ? 'Registra Amministratore Principale' : 'Accesso Battitore'}
        </div>

        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
          {isFirstAdminSetup
            ? "Nessun amministratore è ancora registrato. Il primo che accede qui diventa l'Amministratore principale: solo lui (e le persone che nominerà dalla Cabina di Regia) potrà gestire l'asta."
            : 'Accesso riservato al primo Amministratore e ai Battitori da lui nominati (se sei stato appena nominato, inserisci la tua email e scegli una password di almeno 6 caratteri).'}
        </p>

        {adminAuthError && (
          <div className="mt-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
            {adminAuthError}
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-4 space-y-3">
          <input
            type="email"
            required
            placeholder="Email Amministratore"
            value={adminEmailInput}
            onChange={(e) => setAdminEmailInput(e.target.value)}
            className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-300"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Password (min. 6 caratteri)"
            value={adminPassInput}
            onChange={(e) => setAdminPassInput(e.target.value)}
            className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-300"
          />
          <button
            type="submit"
            disabled={adminAuthLoading}
            className="w-full py-3 rounded-xl bg-red-700 hover:bg-red-800 text-white font-extrabold text-sm shadow cursor-pointer"
          >
            {adminAuthLoading
              ? 'Verifica in corso...'
              : isFirstAdminSetup
              ? 'Registra e Blocca Posto Admin 🔒'
              : 'Entra in Cabina di Regia'}
          </button>
        </form>

        <div className="my-3 flex items-center gap-2 text-xs text-slate-400">
          <div className="flex-1 h-px bg-slate-200" />
          <span>oppure</span>
          <div className="flex-1 h-px bg-slate-200" />
        </div>

        <button
          type="button"
          onClick={onGoogle}
          disabled={adminAuthLoading}
          className="w-full py-2.5 rounded-xl border-2 border-slate-200 hover:bg-slate-50 font-bold text-xs text-slate-700 flex items-center justify-center gap-2 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {isFirstAdminSetup ? 'Registrati con Google (1 clic)' : 'Accedi con Google'}
        </button>
      </div>
    </div>
  );
}
