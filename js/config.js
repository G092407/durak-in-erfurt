// Versionsnummer: bei jedem Update hier hochzählen, sie wird auf der Seite angezeigt.
export const VERSION = '0.4.0';

// Firebase-Zugangsdaten (nicht geheim, sie stehen bei jeder Firebase-Website im Code).
// Der eigentliche Schutz sind die Sicherheitsregeln und der Website-Zugangscode in der Datenbank.
export const firebaseConfig = {
  apiKey: 'AIzaSyBpm5E2QS_LvPI6CjwrNbsRHT1eOK5Y6QQ',
  authDomain: 'durak-in-erfurt.firebaseapp.com',
  databaseURL: 'https://durak-in-erfurt-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'durak-in-erfurt',
  appId: '1:72366346940:web:35494e036a60c2f7ac36b9',
};

// Hintergrundbild der Kneipe. Solange kein Bild da ist (image: null), wird die Kneipe gezeichnet.
// quad = die vier Tischecken im Bild (umgerechnet auf 1600×900): hinten links, hinten rechts, vorne rechts, vorne links.
export const BACKGROUND = {
  image: 'img/kneipe2.jpg',
  quad: [[547, 330], [1250, 450], [1390, 1030], [130, 558]],
  // Vorheriges Bild: image 'img/kneipe.jpg', quad [[340, 337], [1262, 337], [1535, 810], [68, 810]]
};
