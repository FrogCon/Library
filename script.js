var currentActiveOverlays = {
    websiteOverlay: null,
    addActionOverlay: null
};
const loginModal = document.getElementById("loginModal");
const signUpModal = document.getElementById("signUpModal");
const forgotPasswordModal = document.getElementById("forgotPasswordModal");
const closeLoginModal = document.getElementById("closeLoginModal");
const closeSignUpModal = document.getElementById("closeSignUpModal");
const signUpButton = document.getElementById("signUpButton");
const loginButton = document.getElementById("loginButton");
const userStatus = document.getElementById("userStatus");
let activeTab = "Home";

// The Games tab is reused for a short time instead of loading everything again
const GAMES_REFRESH_MS = 2 * 60 * 1000;
let gamesLoadedAt = 0; // 0 = load again next time
let gamesLoadedFor = null; // UID of the user they were loaded for
let libraryChanges = 0; // Counts changes, to spot one made during a load
const userNames = new Map(); // UID -> library name
let myGamesHidden = false; // Whether this user has hidden their own games

let loginChecked = false; // True once Firebase knows if the user is logged in
const MAX_COLLECTION_ATTEMPTS = 3;

// Last day of each Frog Con. Add the new date every year: "New" badges are
// cleared 30 days after each one.
const FROGCON_END_DATES = ["2026-02-01", "2027-01-31"];
const NEW_BADGE_DAYS = 30;

// Import Firebase modules
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, onAuthStateChanged, EmailAuthProvider, reauthenticateWithCredential, verifyBeforeUpdateEmail, updatePassword } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import { getFirestore, collection, doc, query, where, updateDoc, writeBatch, arrayRemove, arrayUnion, deleteDoc, setDoc, getDoc, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

// Get references to Firebase services
const auth = getAuth(); // Uses the app initialized in index.html
const db = getFirestore(); // Uses the same app

// Settles once any sign-up in progress has saved the user's name
let pendingSignUp = Promise.resolve();
let nameCheckedFor = null; // UID already checked since the page loaded

// Authentication Functions
function signUp(email, password, libraryName) {
    pendingSignUp = createUserWithEmailAndPassword(auth, email, password)
        .then(async (userCredential) => {
            const user = userCredential.user;

            // Create Firestore user document
            await setDoc(doc(db, "users", user.uid), {
                isActive: true,
                libraryName,
                role: "user" // optional placeholder
            });

            console.log("User signed up");
            login(email, password);
            signUpModal.style.display = "none";
        })
        .catch(error => {
            console.error("Error during signup:", error.message);
            alert("Sign-up failed, try again...");
        });
}

// Ask for a name if this user doesn't have one, at most once per page load.
// Without it, their picks show as "Unknown User".
async function ensureLibraryName() {
    await pendingSignUp;

    const user = auth.currentUser;
    if (!user || nameCheckedFor === user.uid) return;
    nameCheckedFor = user.uid;

    try {
        const userRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userRef);
        if (userDoc.exists() && userDoc.data().libraryName) return;

        const libraryName = prompt("What name should others see on your library and your picks?")?.trim();
        if (libraryName) {
            await setDoc(userRef, { libraryName }, { merge: true });
            markGamesChanged();
        }
    } catch (err) {
        console.error("Error checking library name:", err);
    }
}

function login(email, password) {
    signInWithEmailAndPassword(auth, email, password)
        .then(userCredential => {
            console.log("User logged in");
            alert("Login successful!");
            // Close the login modal
            const loginModal = document.getElementById("loginModal");
            loginModal.style.display = "none";
        })
        .catch(error => {
            console.error("Error during login:", error.message);
            alert("Login failed, try again...");
        });
}

logoutButton.addEventListener("click", () => {
    signOut(auth)
        .then(() => {
            console.log("User logged out.");
            alert("Logout successful!");
        })
        .catch((error) => {
            console.error("Error during logout:", error.message);
            alert("Logout failed, try again...");
        });
});

// Monitor User State
onAuthStateChanged(auth, (user) => {
    loginChecked = true;

    if (user) {
        // User is logged in
        userStatus.textContent = user.email;
        loginButton.style.display = "none";
        logoutButton.style.display = "block";
        accountLink.style.display = "block";
    } else {
        // User is not logged in
        userStatus.textContent = "Not Logged In";
        loginButton.style.display = "block";
        logoutButton.style.display = "none";
        accountLink.style.display = "none";
        closeAccountModal();
    }

    // Call the appropriate function for the active tab
    if (user && activeTab === "Games") {
        displayGamesTab();
    }
    if (!user) {
        markGamesChanged();
        document.getElementById("Games").innerHTML =
            "<h1>Make Your Selections</h1><p>Log in to see the games.</p>";
        document.getElementById("libraryResults").innerHTML = "";
    }
});

// Close modal
closeLoginModal.addEventListener("click", () => {
    loginModal.style.display = "none";
});

// Close modal if clicking outside the modal
window.addEventListener("click", (event) => {
    if (event.target === loginModal) {
        loginModal.style.display = "none";
    }
});

// Open modal
loginButton.addEventListener("click", () => {
    loginModal.style.display = "block";
});

// Close modal
closeLoginModal.addEventListener("click", () => {
    loginModal.style.display = "none";
    document.getElementById("loginEmail").value = "";
    document.getElementById("loginPassword").value = "";
});

// Open and close the sign-up modal
signUpButton.addEventListener("click", () => {
    loginModal.style.display = "none"; // Close login modal
    document.getElementById("loginEmail").value = "";
    document.getElementById("loginPassword").value = "";
    signUpModal.style.display = "block"; // Open sign-up modal
});

closeSignUpModal.addEventListener("click", () => {
    signUpModal.style.display = "none";
    document.getElementById("signUpName").value = "";
    document.getElementById("signUpEmail").value = "";
    document.getElementById("signUpPassword").value = "";
    document.getElementById("confirmPassword").value = "";
});

// Open the forgot password modal
document.getElementById("forgotPasswordLink").addEventListener("click", () => {
    document.getElementById("forgotPasswordModal").style.display = "block";
    document.getElementById("loginModal").style.display = "none";
});

// Close the forgot password modal
document.getElementById("closeForgotPasswordModal").addEventListener("click", () => {
    document.getElementById("forgotPasswordModal").style.display = "none";
    document.getElementById("forgotPasswordEmail").value = "";
});

// Send password reset email
document.getElementById("forgotPasswordForm").addEventListener("submit", (event) => {
    event.preventDefault(); // Stop the browser reloading the page
    const email = document.getElementById("forgotPasswordEmail").value;

    if (!email) {
        alert("Please enter your email address.");
        return;
    }

    sendPasswordResetEmail(auth, email) // Pass the auth instance as the first argument
        .then(() => {
            alert("If there is an account for that email, a reset link is on its way. Please check your inbox and spam folder.");
            document.getElementById("forgotPasswordModal").style.display = "none";
            document.getElementById("forgotPasswordEmail").value = ""; // Clear the email field
        })
        .catch(error => {
            console.error("Error sending password reset email:", error.message);
            alert("Failed to send reset email. Please try again.");
        });
});

// Close modals if clicking outside them
window.addEventListener("click", (event) => {
    if (event.target === loginModal) {
        loginModal.style.display = "none";
        document.getElementById("loginEmail").value = "";
        document.getElementById("loginPassword").value = "";
    }
    if (event.target === signUpModal) {
        signUpModal.style.display = "none";
        document.getElementById("signUpName").value = "";
        document.getElementById("signUpEmail").value = "";
        document.getElementById("signUpPassword").value = "";
        document.getElementById("confirmPassword").value = "";
    }
    if (event.target === forgotPasswordModal) {
        forgotPasswordModal.style.display = "none";
	document.getElementById("forgotPasswordEmail").value = "";
    }
});

// Handle login
document.getElementById("loginForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;

    // Call the existing login function
    login(email, password);

    // Clear the input fields after submission
    document.getElementById("loginEmail").value = "";
    document.getElementById("loginPassword").value = "";
});

// Handle sign-up
document.getElementById("signUpForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const libraryName = document.getElementById("signUpName").value.trim();
    const email = document.getElementById("signUpEmail").value;
    const password = document.getElementById("signUpPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    if (!libraryName) {
        alert("Please enter a name for others to see.");
        return;
    }

    if (password !== confirmPassword) {
        alert("Passwords do not match!");
        document.getElementById("signUpPassword").value = "";
        document.getElementById("confirmPassword").value = "";
        return;
    }

    signUp(email, password, libraryName);

    // Clear the input fields after submission
    document.getElementById("signUpName").value = "";
    document.getElementById("signUpEmail").value = "";
    document.getElementById("signUpPassword").value = "";
    document.getElementById("confirmPassword").value = "";
});

// === Account Settings ===
const accountModal = document.getElementById("accountModal");
const changeNameForm = document.getElementById("changeNameForm");
const changeEmailForm = document.getElementById("changeEmailForm");
const changePasswordForm = document.getElementById("changePasswordForm");

function closeAccountModal() {
    accountModal.style.display = "none";
    changeNameForm.reset();
    changeEmailForm.reset();
    changePasswordForm.reset();
}

document.getElementById("accountLink").addEventListener("click", (event) => {
    event.preventDefault();
    accountModal.style.display = "block";
    showProfile();
});
document.getElementById("closeAccountModal").addEventListener("click", closeAccountModal);
window.addEventListener("click", (event) => {
    if (event.target === accountModal) closeAccountModal();
});

const hideGamesCheckbox = document.getElementById("hideGames");

async function showProfile() {
    const nameInput = document.getElementById("accountName");
    hideGamesCheckbox.disabled = true; // Until the saved setting is known
    try {
        const userDoc = await getDoc(doc(db, "users", auth.currentUser.uid));
        const profile = userDoc.data() || {};
        // Don't replace anything typed while this was loading
        if (!nameInput.value) nameInput.value = profile.libraryName || "";
        hideGamesCheckbox.checked = profile.gamesHidden === true;
        hideGamesCheckbox.disabled = false;
    } catch (error) {
        console.error("Error loading profile:", error);
    }
}

// Save a change to this user's profile and show it on the Games tab
async function saveProfile(changes) {
    await setDoc(doc(db, "users", auth.currentUser.uid), changes, { merge: true });
    markGamesChanged();
    if (activeTab === "Games") displayGamesTab();
}

hideGamesCheckbox.addEventListener("change", async () => {
    const gamesHidden = hideGamesCheckbox.checked;
    hideGamesCheckbox.disabled = true;
    try {
        await saveProfile({ gamesHidden });
        alert(gamesHidden
            ? "Your games are now hidden from everyone. Nothing was deleted."
            : "Your games are showing again.");
    } catch (error) {
        console.error("Error hiding or showing games:", error);
        hideGamesCheckbox.checked = !gamesHidden;
        alert("Something went wrong, and nothing was changed. Please try again.");
    } finally {
        hideGamesCheckbox.disabled = false;
    }
});

changeNameForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const libraryName = document.getElementById("accountName").value.trim();

    if (!libraryName) {
        alert("Please enter a name for others to see.");
        return;
    }

    submitAccountForm(changeNameForm, async () => {
        await saveProfile({ libraryName });
        alert("Your name has been changed.");
    });
});

// Check the current password, so nobody can take over an account that was left logged in
function checkCurrentPassword(password) {
    const user = auth.currentUser;
    return reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
}

const ACCOUNT_ERRORS = {
    "auth/invalid-credential": "Your current password isn't right.",
    "auth/wrong-password": "Your current password isn't right.",
    "auth/invalid-login-credentials": "Your current password isn't right.",
    "auth/invalid-email": "That email address isn't valid.",
    "auth/invalid-new-email": "That email address isn't valid.",
    "auth/email-already-in-use": "That email can't be used. Please try a different one.",
    "auth/weak-password": "Please choose a longer password, with at least 6 characters.",
    "auth/password-does-not-meet-requirements": "Please choose a stronger password.",
    "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again."
};

// Run an account change with its button disabled, and explain any problem
async function submitAccountForm(form, change) {
    const button = form.querySelector("button");
    button.disabled = true;
    try {
        await change();
        closeAccountModal();
    } catch (error) {
        console.error("Error changing account:", error.code || error.message);
        alert(ACCOUNT_ERRORS[error.code] || "Something went wrong, and nothing was changed. Please try again.");
    } finally {
        button.disabled = false;
    }
}

changeEmailForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const newEmail = document.getElementById("newEmail").value.trim();

    if (newEmail.toLowerCase() === auth.currentUser.email.toLowerCase()) {
        alert("That's already your email.");
        return;
    }

    submitAccountForm(changeEmailForm, async () => {
        await checkCurrentPassword(document.getElementById("emailCurrentPassword").value);
        await verifyBeforeUpdateEmail(auth.currentUser, newEmail);
        alert(`Check ${newEmail} for a link, including the spam folder. After you click it, log in with your new email. Until then, keep using your old one.`);
    });
});

changePasswordForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const newPassword = document.getElementById("newPassword").value;

    if (newPassword !== document.getElementById("confirmNewPassword").value) {
        alert("New passwords do not match!");
        return;
    }

    submitAccountForm(changePasswordForm, async () => {
        await checkCurrentPassword(document.getElementById("passwordCurrentPassword").value);
        await updatePassword(auth.currentUser, newPassword);
        alert("Your password has been changed.");
    });
});

// Define Library functions
function isLoggedIn() {
    const user = auth.currentUser;
    if (!user) {
        alert("You must be logged in to access this feature.");
        loginModal.style.display = "block";
        return false;
    }
    return true;
}

function openTab(evt, tabName) {
    var i, tabcontent, tablinks;

    // Hide all tab content
    tabcontent = document.getElementsByClassName("tabcontent");
    for (i = 0; i < tabcontent.length; i++) {
        tabcontent[i].style.display = "none";
    }

    // Remove the "active" clas from all buttons
    tablinks = document.getElementsByClassName("tablinks");
    for (i = 0; i < tablinks.length; i++) {
        tablinks[i].className = tablinks[i].className.replace(" active", "");
    }

    // Before the login check finishes, onAuthStateChanged loads the games instead
    if (tabName === 'Games' && loginChecked) {
        // Clicking Games while it's already open always refreshes it
        if (activeTab === 'Games') markGamesChanged();
        displayGamesTab();
    }

    if (tabName === 'ModifyGames') {
        document.getElementById('bggUsername').value = '';
        document.getElementById('searchResults').innerHTML = '';
        document.getElementById('bggSearchQuery').value = '';
        document.getElementById('libraryResults').innerHTML = '';
    }

    // Update the active tab
    activeTab = tabName;

    // Show the selected tab and set the clicked button as active
    document.getElementById(tabName).style.display = "block";
    evt.currentTarget.className += " active";
}

// Attach event listeners to the buttons
document.getElementById("homeTab").addEventListener("click", (event) => openTab(event, "Home"));
document.getElementById("gamesTab").addEventListener("click", (event) => openTab(event, "Games"));
document.getElementById("modifyGamesTab").addEventListener("click", (event) => openTab(event, "ModifyGames"));
document.getElementById("getCollectionButton").addEventListener("click", getCollection);
document.getElementById("searchGamesButton").addEventListener("click", () => searchGames(document.getElementById("searchGamesButton")));
document.getElementById("searchLibraryButton").addEventListener("click", () => searchLibrary(document.getElementById("searchLibraryButton")));

// Automatically open the default tab on page load
document.getElementById("homeTab").click();

const BGG_COLLECTION_URL =
  "https://getbggcollection-qj3gq57tma-uc.a.run.app";

const BGG_SEARCH_URL =
  "https://searchbgggames-qj3gq57tma-uc.a.run.app";

const BGG_DETAILS_URL =
  "https://getbgggamedetails-qj3gq57tma-uc.a.run.app";

// Call one of our BGG functions, which only answer logged-in users
async function fetchFromBGG(url) {
    const token = await auth.currentUser.getIdToken();
    return fetch(url, { headers: { Authorization: `Bearer ${token}` } });
}

async function getCollection() {
    await auth.authStateReady();
    if (!isLoggedIn()) return;

    const username = document.getElementById('bggUsername').value.trim();
    const statusDiv = document.getElementById('statusMessage');
    const button = document.getElementById('getCollectionButton');

    if (!username) {
        alert('Please Enter A Username.');
        statusDiv.textContent = '';
        return;
    }

    button.disabled = true; // One import at a time
    statusDiv.textContent = 'Fetching Library...';

    try {
        const includeExpansions = document.getElementById('includeExpansions').checked;
        const games = await fetchCollection(username, statusDiv, includeExpansions ? '' : 'exclude');
        if (games && games.length === 0) {
            statusDiv.textContent = "No games are marked as owned in that BGG collection.";
        } else if (games && auth.currentUser) {
            // Only needed to tell expansions apart from games that left the collection
            const fetchExpansions = () => includeExpansions
                ? []
                : fetchCollection(username, statusDiv, 'only');
            await importCollection(games, fetchExpansions);
        }
    } catch (error) {
        console.error(error);
        statusDiv.textContent = "Sorry, something went wrong. Please try again later.";
    } finally {
        button.disabled = false;
    }
}

// Returns the games in a collection, or null after telling the user what went wrong.
// expansions: '' = include them, 'exclude' = leave them out, 'only' = nothing else.
// BGG prepares collections in the background, so it may need a few tries.
async function fetchCollection(username, statusDiv, expansions) {
    for (let attempt = 1; attempt <= MAX_COLLECTION_ATTEMPTS; attempt++) {
        const response = await fetchFromBGG(
            `${BGG_COLLECTION_URL}?username=${encodeURIComponent(username)}&expansions=${expansions}`);
        if (!response.ok) throw new Error(`Collection request failed: ${response.status}`);
        const data = new DOMParser().parseFromString(await response.text(), "text/xml");

        if (data.getElementsByTagName('errors').length > 0) {
            statusDiv.textContent = "BGG couldn't find that collection. Please check your username.";
            return null;
        }
        if (data.getElementsByTagName('items').length > 0) return parseCollection(data);

        if (attempt < MAX_COLLECTION_ATTEMPTS) {
            statusDiv.textContent =
                `Library not ready yet. Retrying (${attempt}/${MAX_COLLECTION_ATTEMPTS})...`;
            await new Promise(resolve => setTimeout(resolve, 10000));
        }
    }

    statusDiv.textContent = "BGG is still preparing your library. Please try again in a few minutes.";
    return null;
}

function parseCollection(data) {
    const games = [];
    const seenIds = new Set(); // BGG lists a game once per copy owned

    for (const item of data.getElementsByTagName('item')) {
      // Editions are nested <item> elements without an objectid; skip them
      const objectId = Number(item.getAttribute('objectid'));
      if (!objectId || seenIds.has(objectId)) continue;
      seenIds.add(objectId);

      const thumbnailElement = item.getElementsByTagName('thumbnail')[0];

      games.push({
        name: item.getElementsByTagName('name')[0].textContent,
        objectId,
        thumbnail: thumbnailElement ? thumbnailElement.textContent : './no-image.png',
        status: [],
        newGame: 'Y'
      });
    }

    return games;
}

async function importCollection(extractedData, fetchExpansions) {
    const statusDiv = document.getElementById('statusMessage');

    // Show the first 10 game names for confirmation
    const firstSet = extractedData.slice(0, 10).map(g => g.name).join('\n');
    const confirmation = confirm(
      `Here are the first 10 games from this collection:\n\n${firstSet}\n\nDoes this look correct?`
    );
    if (!confirmation) {
      statusDiv.innerHTML = '';
      return;
    }
  
    // 1) If confirmed, fetch user's Firestore games (via UID)
    statusDiv.innerHTML = 'Loading Library...';
  
    const existingGames = await fetchUserGames();
    await ensureLibraryName();

    // 2) Find existing games that aren't in the collection
    const newObjectIds = extractedData.map(g => g.objectId);
    const missingGames = existingGames.filter(g => !newObjectIds.includes(g.objectId));

    // Some may be expansions, which are in the collection but weren't wanted
    let ownedExpansions = [];
    if (missingGames.some(g => !isBlankEntry(g))) {
        statusDiv.textContent = 'Checking for expansions...';
        const expansions = await fetchExpansions();
        if (!expansions) return;
        const expansionIds = new Set(expansions.map(g => g.objectId));
        ownedExpansions = missingGames.filter(g => expansionIds.has(g.objectId));
    }
    const otherMissing = missingGames.filter(g => !ownedExpansions.includes(g));

    const removeExpansions = ownedExpansions.length > 0 && confirmExpansionRemovals(ownedExpansions);
    const removeMissing = otherMissing.length > 0 && confirmRemovals(otherMissing);
    const gamesToRemove = [
        ...(removeExpansions ? ownedExpansions : []),
        ...(removeMissing ? otherMissing : [])
    ];

    // 3) Find the games that the user doesn't already own
    const existingObjectIds = existingGames.map(g => g.objectId);
    const newGames = extractedData.filter(g => !existingObjectIds.includes(g.objectId));

    statusDiv.textContent = 'Updating Library...';
    const picks = newGames.length > 0
        ? await fetchExistingPicks(newGames.map(g => g.objectId))
        : new Map();

    const removals = await runForEach(gamesToRemove, removeGame);
    const additions = await runForEach(newGames, g =>
        addGame({ ...g, status: picks.get(g.objectId) }));

    showImportSummary(statusDiv, {
        'Removed': removals.done,
        'Not in your BGG collection, but kept': removeMissing ? [] : otherMissing,
        'Expansions kept': removeExpansions ? [] : ownedExpansions,
        'Could not be removed': removals.failed,
        'Added': additions.done,
        'Could not be added': additions.failed
    });

    const failed = removals.failed.length + additions.failed.length;
    alert(`Import finished: ${additions.done.length} added, ${removals.done.length} removed` +
        (failed > 0 ? `, ${failed} failed. Please try again.` : '.') +
        "\n\nThe full list is under the Get Collection button.");
}

// Run an action on every game, and report which ones worked
async function runForEach(games, action) {
    const results = await Promise.allSettled(games.map(action));
    results.filter(result => result.status === 'rejected')
        .forEach(result => console.error('Import error:', result.reason));
    return {
        done: games.filter((_, i) => results[i].status === 'fulfilled'),
        failed: games.filter((_, i) => results[i].status === 'rejected')
    };
}

// List what an import changed. Click a heading to open or close its list.
function showImportSummary(statusDiv, groups) {
    statusDiv.textContent = '';
    for (const [title, games] of Object.entries(groups)) {
        if (games.length === 0) continue;

        const details = document.createElement('details');
        details.className = 'import-summary';
        details.open = title !== 'Added'; // This one can be very long
        const summary = document.createElement('summary');
        summary.textContent = `${title}: ${games.length}`;
        const list = document.createElement('ul');
        games.map(getGameLabel).sort((a, b) => a.localeCompare(b)).forEach(name => {
            const item = document.createElement('li');
            item.textContent = name;
            list.appendChild(item);
        });
        details.append(summary, list);
        statusDiv.appendChild(details);
    }

    if (!statusDiv.hasChildNodes()) {
        statusDiv.textContent = 'Your library already matches this BGG collection.';
    }
}

// Imports before v2.27 could save a nameless entry with ID 0, which isn't a game
function isBlankEntry(game) {
    return !game.objectId;
}

function getGameLabel(game) {
    return isBlankEntry(game) ? '(Blank entry, not a real game)' : game.name;
}

// Game names for a popup, one per line
function listNames(games) {
    const maxNames = 15; // Keeps the popup short enough to read
    const names = games.slice(0, maxNames).map(game => game.name);
    if (games.length > maxNames) {
        names.push(`...and ${games.length - maxNames} more`);
    }
    return names.join('\n');
}

function confirmExpansionRemovals(expansions) {
    return confirm(
        `This import leaves out expansions, but ${expansions.length} expansion(s) are already in your library:\n\n` +
        `${listNames(expansions)}\n\n` +
        "OK = remove these expansions\nCancel = keep them"
    );
}

// Ask once about all the games that aren't in the imported collection
function confirmRemovals(games) {
    const blankEntries = games.filter(isBlankEntry);
    const realGames = games.filter(game => !isBlankEntry(game));
    const blankNote = "Your library has a blank entry left behind by an old import. " +
        "It is not a real game and is safe to remove.";

    if (realGames.length === 0) {
        return confirm(`${blankNote}\n\nOK = remove it\nCancel = keep it`);
    }

    return confirm(
        `${realGames.length} game(s) in your library are not in this BGG collection:\n\n${listNames(realGames)}\n\n` +
        (blankEntries.length > 0 ? `${blankNote}\n\n` : '') +
        "OK = remove them all from your library\nCancel = keep them all"
    );
}

async function fetchUserGames() {
  const userUID = auth.currentUser.uid;
  const userCollectionRef = collection(db, userUID); 
  const snapshot = await getDocs(userCollectionRef);

  const gamesArray = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    gamesArray.push({
      name: data.name,
      docName: docSnap.id,
      objectId: Number(data.objectId),
      thumbnail: data.thumbnail,
      newGame: data.newGame, 
      status: data.status
    });
  });

  return gamesArray;
}

// The most recent day on which "New" badges were cleared
function getNewBadgeCutoff() {
    const cutoffs = FROGCON_END_DATES.map(endDate => {
        const cutoff = new Date(`${endDate}T00:00:00`);
        cutoff.setDate(cutoff.getDate() + NEW_BADGE_DAYS);
        return cutoff;
    });
    const now = new Date();
    return new Date(Math.max(0, ...cutoffs.filter(cutoff => cutoff <= now)));
}

// Games saved before v2.27 have no addedAt date and count as not new
function isNewGame(gameData, cutoff) {
    return gameData.newGame === "Y" && !!gameData.addedAt && gameData.addedAt.toDate() >= cutoff;
}

// Load the games again the next time the Games tab opens
function markGamesChanged() {
    libraryChanges++;
    gamesLoadedAt = 0;
}

// isActive is set by the organizer, gamesHidden by the user in their account settings
function areGamesShown(userData) {
    return userData.isActive !== false && userData.gamesHidden !== true;
}

async function fetchAllGames() {
    const newBadgeCutoff = getNewBadgeCutoff();


    // Get all users (to know their UID and libraryName)
    const usersSnap = await getDocs(collection(db, "users"));
    let gameMap = new Map(); // key: objectId, value: game data plus owner info
  
    usersSnap.docs.forEach(userDoc => userNames.set(userDoc.id, userDoc.data().libraryName));

    // Load every user's top-level collection at the same time
    const libraries = await Promise.all(usersSnap.docs.map(async userDoc => ({
        userDoc,
        gamesSnap: await getDocs(collection(db, userDoc.id))
    })));
    const visible = libraries.filter(({ userDoc }) => areGamesShown(userDoc.data()));
    const hidden = libraries.filter(({ userDoc }) => !areGamesShown(userDoc.data()));

    visible.forEach(({ userDoc, gamesSnap }) => {
      const userUID = userDoc.id;
      const libraryName = userDoc.data().libraryName || "(No Library Name)";

      gamesSnap.forEach(gameDoc => {
        const gData = gameDoc.data();
        // Save additional info for grouping later
        gData.ownerUID = userUID;
        gData.libraryName = libraryName;
        gData.docName = gameDoc.id;
        gData.newGame = isNewGame(gData, newBadgeCutoff) ? "Y" : "N";
        const objectId = gData.objectId;
        const status = Array.isArray(gData.status) ? gData.status : [];
        const copy = { ownerUID: userUID, docName: gameDoc.id, status };
  
        if (gameMap.has(objectId)) {
            const existing = gameMap.get(objectId);
            if (!existing.sharedOwners) {
              existing.sharedOwners = [{ ownerUID: existing.ownerUID, libraryName: existing.libraryName }];
            }
            existing.sharedOwners.push({ ownerUID: gData.ownerUID, libraryName: gData.libraryName });
            // Picks may be stored on any owner's copy, so combine them
            existing.status = [...new Set([...existing.status, ...status])];
            existing.copies.push(copy);
            // A shared game is only new if every owner's copy is new
            if (gData.newGame === "N") existing.newGame = "N";
          } else {
            gData.status = status;
            gData.copies = [copy]; // every owner's document for this game
            gameMap.set(objectId, gData);
          }
          
      });
    });

    // Hidden owners aren't listed, but picks on their copies of a shared game
    // still count, and are kept up to date for when they're shown again
    hidden.forEach(({ userDoc, gamesSnap }) => {
        gamesSnap.forEach(gameDoc => {
            const { objectId, status: savedStatus } = gameDoc.data();
            const game = gameMap.get(objectId);
            if (!game) return;
            const status = Array.isArray(savedStatus) ? savedStatus : [];
            game.status = [...new Set([...game.status, ...status])];
            game.copies.push({ ownerUID: userDoc.id, docName: gameDoc.id, status });
        });
    });

    const me = usersSnap.docs.find(userDoc => userDoc.id === auth.currentUser?.uid);
    myGamesHidden = me?.data().gamesHidden === true;

    // Return as an array
    return Array.from(gameMap.values());
}  

// Look up who has already picked these games on other owners' copies.
// Returns a Map of objectId -> array of user UIDs.
async function fetchExistingPicks(objectIds) {
    const picks = new Map(objectIds.map(id => [id, new Set()]));
    const usersSnap = await getDocs(collection(db, "users"));
    const lookups = [];

    for (const userDoc of usersSnap.docs) {
        // Firestore allows at most 30 values in an "in" query
        for (let i = 0; i < objectIds.length; i += 30) {
            lookups.push(getDocs(query(
                collection(db, userDoc.id),
                where("objectId", "in", objectIds.slice(i, i + 30))
            )));
        }
    }

    for (const snapshot of await Promise.all(lookups)) {
        snapshot.forEach(gameDoc => {
            const { objectId, status } = gameDoc.data();
            if (Array.isArray(status)) {
                status.forEach(uid => picks.get(objectId).add(uid));
            }
        });
    }

    return new Map([...picks].map(([id, uids]) => [id, [...uids]]));
}

// Fill in picks missing from the current user's own copies of shared games,
// so they are kept if the other owners remove the game.
async function syncMyCopies(allGames, userUID) {
    const updates = [];
    for (const game of allGames) {
        for (const copy of game.copies) {
            if (copy.ownerUID !== userUID) continue;
            const missing = game.status.filter(uid => !copy.status.includes(uid));
            if (missing.length > 0) {
                updates.push(updateDoc(doc(db, userUID, copy.docName), {
                    status: arrayUnion(...missing)
                }));
            }
        }
    }
    await Promise.all(updates);
}

// Fetch the thumbnails for up to 20 games in one request.
// Returns a Map of game ID -> thumbnail URL, without games that have none.
async function fetchThumbnails(gameIds) {
    const thumbnails = new Map();
    try {
        const response = await fetchFromBGG(`${BGG_DETAILS_URL}?id=${gameIds.join(',')}`);
        const data = new DOMParser().parseFromString(await response.text(), "text/xml");
        for (const item of data.documentElement.children) {
            const thumbnail = item.getElementsByTagName('thumbnail')[0];
            if (thumbnail) thumbnails.set(item.getAttribute('id'), thumbnail.textContent);
        }
    } catch (error) {
        console.error('Error fetching thumbnails:', error);
    }
    return thumbnails;
}

async function searchGames(button) {
    await auth.authStateReady();
    if (!isLoggedIn()) return;

    const query = document.getElementById('bggSearchQuery').value.trim();
    if (!query) {
        alert('Please enter a game to search for.');
        return;
    }

    try {
        const response = await fetchFromBGG(`${BGG_SEARCH_URL}?query=${encodeURIComponent(query)}`);
        if (!response.ok) throw new Error(`Search failed: ${response.status}`);
        const data = new DOMParser().parseFromString(await response.text(), "text/xml");
        if (data.getElementsByTagName('items').length === 0) throw new Error('Unexpected search response');
        displaySearchResults(data, button);
    } catch (error) {
        console.error('Error searching games:', error);
        document.getElementById('searchResults').textContent = 'Search failed. Please try again later.';
    }
}

// Closest names first: exact matches, then names starting with the search,
// then everything else in BGG's order
function sortSearchResults(data) {
    const search = document.getElementById('bggSearchQuery').value.trim().toLowerCase();
    const rank = item => {
        const name = item.getElementsByTagName('name')[0].getAttribute('value').toLowerCase();
        if (name === search) return 0;
        return name.startsWith(search) ? 1 : 2;
    };
    return Array.from(data.getElementsByTagName('item')).sort((a, b) => rank(a) - rank(b));
}

function displaySearchResults(data, button) {
    var items = sortSearchResults(data);
    var resultsDiv = document.getElementById('searchResults');
    resultsDiv.innerHTML = ''; // Clear previous results

    if (items.length === 0) {
        resultsDiv.textContent = 'No games found.';
        return;
    }

    const maxItemsToShow = 18; // Maximum number of items to display
    if (items.length > maxItemsToShow) {
        const notice = document.createElement('p');
        notice.textContent = `Showing ${maxItemsToShow} of ${items.length} results. ` +
            "If your game isn't here, try typing more of its name.";
        resultsDiv.appendChild(notice);
    }

    var rowDiv = document.createElement('div');
    rowDiv.className = 'result-row';
    resultsDiv.appendChild(rowDiv);

    const shownItems = items.slice(0, maxItemsToShow);
    const thumbnailsPromise = fetchThumbnails(shownItems.map(item => item.getAttribute('id')));

    for (var i = 0; i < shownItems.length; i++) {
        var objectId = items[i].getAttribute('id');
        var name = items[i].getElementsByTagName('name')[0].getAttribute('value');

        var resultDiv = document.createElement('div');
        resultDiv.className = 'result-item'; // CSS class for styling

        var thumbnailImg = document.createElement('img');
        thumbnailImg.alt = 'Loading thumbnail...';
        thumbnailImg.className = 'thumbnail-img'; // CSS class for styling

        var nameDiv = document.createElement('div');
        nameDiv.textContent = name;
        nameDiv.className = 'game-name'; // CSS class for styling

        resultDiv.appendChild(thumbnailImg);
        resultDiv.appendChild(nameDiv);

        var status = [];
	    var newGame = 'Y';

        // Display the thumbnail once it's loaded
        const image = thumbnailImg;
        const gameId = objectId;
        const thumbnailPromise = thumbnailsPromise.then(
            thumbnails => thumbnails.get(gameId) || './no-image.png'
        );
        thumbnailPromise.then(url => { image.src = url; });

        // Setup click event
        resultDiv.onclick = createClickHandler(name, objectId, thumbnailPromise, status, newGame, resultDiv);

        rowDiv.appendChild(resultDiv);
    }

    button.scrollIntoView({ behavior: 'smooth' });
}

// Connect the "Show" menu to the game tiles on the page
function setUpGameFilter(gamesDiv, userUID) {
    const filterSelect = gamesDiv.querySelector('#gameFilter');
    const filterMessage = gamesDiv.querySelector('#gameFilterMessage');
    const wantedRow = gamesDiv.querySelector('#mostWanted');

    // Remember where each tile belongs, because "Most wanted" moves them
    const sections = [...gamesDiv.querySelectorAll('.owner-games')].map(section => {
        const row = section.querySelector('.result-row');
        return { section, row, header: section.previousElementSibling, items: [...row.children] };
    });

    filterSelect.addEventListener('change', () => {
        const filter = filterSelect.value;
        let total = 0;

        sections.forEach(({ section, row, header, items }) => {
            row.append(...items); // Bring back any tiles that were moved
            let shown = 0;
            items.forEach(item => {
                item.querySelector('.wanted-info')?.remove();
                const pickedBy = item.game.status;
                const matches = filter === 'all'
                    || (filter === 'mine' ? pickedBy.includes(userUID) : pickedBy.length > 0);
                item.style.display = matches ? '' : 'none';
                if (matches) shown++;
            });
            total += shown;

            const showSection = shown > 0 && filter !== 'wanted';
            header.style.display = showSection ? '' : 'none';
            // "All games" goes back to closed sections, like when the tab opens
            section.style.display = showSection && filter !== 'all' ? 'block' : 'none';
        });

        if (filter === 'wanted') {
            const wanted = sections.flatMap(({ items }) => items)
                .filter(item => item.game.status.length > 0)
                .sort((a, b) => b.game.status.length - a.game.status.length
                    || a.game.name.localeCompare(b.game.name));
            wanted.forEach(item => {
                const info = document.createElement('div');
                info.className = 'wanted-info';
                item.appendChild(info);
                updateWantedInfo(item);
            });
            wantedRow.append(...wanted);
        }

        filterMessage.textContent = total > 0 ? '' : 'No games to show.';
    });
}

// Pick count and owners, shown on tiles in the "Most wanted" list
function updateWantedInfo(item) {
    const info = item.querySelector('.wanted-info');
    if (!info) return;

    const { status, sharedOwners, libraryName } = item.game;
    const owners = sharedOwners ? sharedOwners.map(owner => owner.libraryName) : [libraryName];
    info.textContent = `${status.length} ${status.length === 1 ? 'pick' : 'picks'}\n${owners.length === 1 ? 'Owner' : 'Owners'}: ${owners.join(', ')}`;
}

async function displayGamesTab() {
    if (!isLoggedIn()) return;

    await ensureLibraryName();

    const isFresh = Date.now() - gamesLoadedAt < GAMES_REFRESH_MS;
    if (isFresh && gamesLoadedFor === auth.currentUser?.uid) return;

    const changesBefore = libraryChanges;
    showLoadingOverlay();

    try {
        // Fetch all games from every user's top-level collection.
        const allGames = await fetchAllGames();
        if (!auth.currentUser) { // Logged out while loading
            hideLoadingOverlay();
            return;
        }
        const userUID = auth.currentUser ? auth.currentUser.uid : null;
        // Runs in the background; the page doesn't need to wait for it
        syncMyCopies(allGames, userUID).catch(err =>
            console.error("Error syncing picks to your copies:", err));
        var gamesDiv = document.getElementById('Games');
        gamesDiv.innerHTML = '<h1>Make Your Selections</h1>'; // Clear previous content and add title

        if (myGamesHidden) {
            const notice = document.createElement('p');
            notice.className = 'hidden-notice';
            notice.textContent = 'Your games are hidden from everyone. You can show them again in Account settings.';
            gamesDiv.appendChild(notice);
        }

        // Create the menu for choosing which games to show
        const filterDiv = document.createElement('div');
        filterDiv.className = 'game-filter';
        const filterLabel = document.createElement('label');
        filterLabel.htmlFor = 'gameFilter';
        filterLabel.textContent = 'Show: ';
        const filterSelect = document.createElement('select');
        filterSelect.id = 'gameFilter';
        filterSelect.add(new Option('All games', 'all'));
        filterSelect.add(new Option('My picks', 'mine'));
        filterSelect.add(new Option("Everyone's picks", 'anyone'));
        filterSelect.add(new Option('Most wanted', 'wanted'));
        const filterMessage = document.createElement('p');
        filterMessage.id = 'gameFilterMessage';
        filterDiv.append(filterLabel, filterSelect, filterMessage);
        const wantedRow = document.createElement('div');
        wantedRow.id = 'mostWanted';
        wantedRow.className = 'result-row';
        gamesDiv.append(filterDiv, wantedRow);

        // Separate shared games from individual ones.
        let sharedGames = allGames.filter(game => game.sharedOwners && game.sharedOwners.length > 1);
        let individualGames = allGames.filter(game => !game.sharedOwners || game.sharedOwners.length < 2);

        // --- Render the Shared Library ---
        if (sharedGames.length > 0) {
            // Sort shared games
            sharedGames.sort((a, b) => {
                // If a is new and b is not, a comes first.
                if (a.newGame === "Y" && b.newGame !== "Y") return -1;
                // If b is new and a is not, b comes first.
                if (a.newGame !== "Y" && b.newGame === "Y") return 1;
                // Otherwise, sort alphabetically by name.
                return a.name.localeCompare(b.name);
              });              
            
            // Create a container for the shared library (collapsed by default)
            var sharedOwnerDiv = document.createElement('div');
            sharedOwnerDiv.className = 'owner-games';
            sharedOwnerDiv.style.display = 'none';  // Collapsed by default
        
            // Create a header for the shared library
            var sharedHeader = document.createElement('h2');
            sharedHeader.innerHTML = "Shared Library";
            sharedHeader.className = 'owner-header';
            sharedHeader.onclick = createOwnerHeaderClickHandler(sharedHeader, sharedOwnerDiv);
        
            // Append the header to the main container (gamesDiv)
            gamesDiv.appendChild(sharedHeader);
        
            // Create a single row container for the shared library games
            var sharedRowDiv = document.createElement('div');
            sharedRowDiv.className = 'result-row';
        
            // Append the row container to the sharedOwnerDiv
            sharedOwnerDiv.appendChild(sharedRowDiv);
        
            // Append the sharedOwnerDiv to the main container (gamesDiv)
            gamesDiv.appendChild(sharedOwnerDiv);

            sharedGames.forEach(game => {
                // Create the game element (similar to below)
                var resultDiv = document.createElement('div');
                resultDiv.className = 'result-item';
                resultDiv.game = game; // Used by the filter menu
                
                // (Set the background color based on status as before)
                let statusArray = Array.isArray(game.status) ? game.status : [];
                if (userUID && statusArray.includes(userUID)) {
                    resultDiv.style.backgroundColor = "darkgreen"; // Current user selected
                } else if (statusArray.length > 0) {
                    resultDiv.style.backgroundColor = "lightgreen";
                } else {
                    resultDiv.style.backgroundColor = "";
                }
                resultDiv.dataset.status = statusArray;
                
                // Build thumbnail and name elements
                var thumbnailImg = document.createElement('img');
                thumbnailImg.loading = 'lazy'; // Only download pictures when they're shown
                thumbnailImg.src = game.thumbnail || './no-image.png';
                thumbnailImg.alt = game.name;
                thumbnailImg.className = 'thumbnail-img';

                var nameDiv = document.createElement('div');
                nameDiv.textContent = game.name;
                nameDiv.className = 'game-name';

                if (game.newGame === "Y") {
                    // Create a "New Game" indicator
                    const newGameIndicator = document.createElement('img');
                    newGameIndicator.src = './new.png'; // Path to the "new game" icon
                    newGameIndicator.alt = 'New Game';
                    newGameIndicator.style = `
                        position: absolute; 
                        top: -10px; 
                        left: -10px; 
                        width: 40px; 
                        height: 40px; 
                    `;
                
                    // Append the "New Game" indicator to the resultDiv
                    resultDiv.appendChild(newGameIndicator);
                }
    
                // Create overlays but keep them hidden initially
                var websiteOverlay = document.createElement('div');
                websiteOverlay.style = 'position: absolute; top: 0; left: 0; width: 100%; height: 50%; background-color: rgba(255, 0, 0, 0.5); color: white; display: flex; justify-content: center; align-items: center; display: none; border-top-left-radius: 1rem; border-top-right-radius: 1rem; text-shadow: 2px 2px 4px #000000;';
                var websiteText = document.createElement('span');
                websiteText.textContent = 'View On BGG';
                websiteText.style = `background-color: rgba(0, 0, 0, 0.5); padding: 0.5rem 1rem; border-radius: 0.5rem;`;
                websiteOverlay.appendChild(websiteText);
                websiteOverlay.onclick = function(event) {
                    window.open(`https://boardgamegeek.com/boardgame/${game.objectId}`, '_blank');
                    hideOverlays(websiteOverlay, addActionOverlay);
                    // Re-enable showing overlays on click
                    resultDiv.onclick = showOverlaysFunction(websiteOverlay, addActionOverlay);
                    event.stopPropagation(); // Prevent triggering clicks on underlying elements
                };
    
                var addActionOverlay = document.createElement('div');
                addActionOverlay.style = `
                    position: absolute; 
                    bottom: 0; 
                    right: 0; 
                    width: 100%; 
                    height: 50%; 
                    background-color: rgba(0, 255, 0, 0.5); 
                    color: white; 
                    display: flex; 
                    justify-content: center; 
                    align-items: center; 
                    display: none;
                    border-bottom-left-radius: 1rem; 
                    border-bottom-right-radius: 1rem; 
                    text-shadow: 2px 2px 4px #000000;
                `;
                
                // Create an image element for the "Add/Remove" icon
                var addActionImage = document.createElement('img');
                addActionImage.src = './thumbUp.png'; // Path to the image
                addActionImage.alt = 'Add/Remove';
                addActionImage.style = `
                    width: 90px; 
                    height: 90px; 
                `;
                
                // Append the image to the overlay
                addActionOverlay.appendChild(addActionImage);
    
                // Update the color of the image based on data-status
                function updateThumbColor() {
                    const status = resultDiv.dataset.status || "";
                    const hasUsers = status.trim() !== ""; // Check if there are any users in data-status
                    addActionImage.style.filter = hasUsers ? "none" : "grayscale(100%)"; // Gray if no users
                }
                
                // Call updateThumbColor initially and on data-status changes
                updateThumbColor();
    
                var userCountIndicator = document.createElement('div');
                userCountIndicator.style = `
                    position: absolute; 
                    top: 0px; 
                    right: 0px; 
                    width: 32px; 
                    height: 32px; 
                    border-radius: 16px; 
                    background-color: rgba(0, 0, 0, 0.5); 
                    color: white; 
                    display: flex; 
                    justify-content: center; 
                    align-items: center; 
                    font-weight: bold;
                    box-shadow: 0px 2px 5px rgba(0, 0, 0, 0.5);
                    cursor: pointer;
                    z-index: 10;
                `;
                
                // Append the indicator to the resultDiv
                resultDiv.appendChild(userCountIndicator);

                userCountIndicator.addEventListener("click", (event) => {
                    event.stopPropagation();
                    showGameInfoModal(game);
                });

                // Initial update of the user count
                updateInfoIndicator(game, userCountIndicator);
                
                // Click handler for the overlay
                addActionOverlay.onclick = function(event) {
                    createGameClickHandler(game, resultDiv, userCountIndicator)().then(updateThumbColor);
                    hideOverlays(websiteOverlay, addActionOverlay);
                    updateThumbColor();
                    // Re-enable showing overlays on click
                    resultDiv.onclick = showOverlaysFunction(websiteOverlay, addActionOverlay);
                    event.stopPropagation(); // Prevent triggering clicks on underlying elements
                };

                resultDiv.style.position = 'relative';
                resultDiv.appendChild(websiteOverlay);
                resultDiv.appendChild(addActionOverlay);
    
                // Initial click on the game item shows the overlays
                resultDiv.onclick = showOverlaysFunction(websiteOverlay, addActionOverlay);

                // Here we manually append thumbnail and name:
                resultDiv.appendChild(thumbnailImg);
                resultDiv.appendChild(nameDiv);
                
                sharedRowDiv.appendChild(resultDiv);
            });
        }

        // --- Render Individual Libraries ---
        // Sort individual games by owner (libraryName), then newGame, then name.
        individualGames.sort((a, b) => {
            if (a.libraryName !== b.libraryName) {
                return a.libraryName.localeCompare(b.libraryName);
            }
            // Keep people with the same name apart
            if (a.ownerUID !== b.ownerUID) {
                return a.ownerUID.localeCompare(b.ownerUID);
            }
            if (a.newGame === "Y" && b.newGame !== "Y") return -1;
            if (a.newGame !== "Y" && b.newGame === "Y") return 1;
            return a.name.localeCompare(b.name);
        });

        var currentOwner = null;
        var ownerDiv;
        var rowDiv;

        individualGames.forEach(game => {
            if (game.ownerUID !== currentOwner) {
                currentOwner = game.ownerUID;
                ownerDiv = document.createElement('div');
                ownerDiv.className = 'owner-games';
                ownerDiv.style.display = 'none';

                var ownerHeader = document.createElement('h2');
                ownerHeader.textContent = game.libraryName;
                ownerHeader.className = 'owner-header';
                ownerHeader.onclick = createOwnerHeaderClickHandler(ownerHeader, ownerDiv);

                gamesDiv.appendChild(ownerHeader);

                rowDiv = document.createElement('div');
                rowDiv.className = 'result-row';
                ownerDiv.appendChild(rowDiv);

                gamesDiv.appendChild(ownerDiv);
            }

            var resultDiv = document.createElement('div');
            resultDiv.className = 'result-item';
            resultDiv.game = game; // Used by the filter menu

            let statusArray = Array.isArray(game.status) ? game.status : [];
            if (userUID && statusArray.includes(userUID)) {
                resultDiv.style.backgroundColor = "darkgreen";
            } else if (statusArray.length > 0) {
                resultDiv.style.backgroundColor = "lightgreen";
            } else {
                resultDiv.style.backgroundColor = "";
            }
            resultDiv.dataset.status = statusArray;

            var thumbnailImg = document.createElement('img');
            thumbnailImg.loading = 'lazy'; // Only download pictures when they're shown
            thumbnailImg.src = game.thumbnail || './no-image.png';
            thumbnailImg.alt = game.name;
            thumbnailImg.className = 'thumbnail-img';

            var nameDiv = document.createElement('div');
            nameDiv.textContent = game.name;
            nameDiv.className = 'game-name';

            if (game.newGame === "Y") {
                const newGameIndicator = document.createElement('img');
                newGameIndicator.src = './new.png';
                newGameIndicator.alt = 'New Game';
                newGameIndicator.style = `
                    position: absolute; 
                    top: -10px; 
                    left: -10px; 
                    width: 40px; 
                    height: 40px;
                `;
                resultDiv.appendChild(newGameIndicator);
            }

            // Create overlays but keep them hidden initially
            var websiteOverlay = document.createElement('div');
            websiteOverlay.style = 'position: absolute; top: 0; left: 0; width: 100%; height: 50%; background-color: rgba(255, 0, 0, 0.5); color: white; display: flex; justify-content: center; align-items: center; display: none; border-top-left-radius: 1rem; border-top-right-radius: 1rem; text-shadow: 2px 2px 4px #000000;';
            var websiteText = document.createElement('span');
            websiteText.textContent = 'View On BGG';
            websiteText.style = `background-color: rgba(0, 0, 0, 0.5); padding: 0.5rem 1rem; border-radius: 0.5rem;`;
            websiteOverlay.appendChild(websiteText);
            websiteOverlay.onclick = function(event) {
                window.open(`https://boardgamegeek.com/boardgame/${game.objectId}`, '_blank');
                hideOverlays(websiteOverlay, addActionOverlay);
                // Re-enable showing overlays on click
                resultDiv.onclick = showOverlaysFunction(websiteOverlay, addActionOverlay);
                event.stopPropagation(); // Prevent triggering clicks on underlying elements
            };

            var addActionOverlay = document.createElement('div');
            addActionOverlay.style = `
                position: absolute; 
                bottom: 0; 
                right: 0; 
                width: 100%; 
                height: 50%; 
                background-color: rgba(0, 255, 0, 0.5); 
                color: white; 
                display: flex; 
                justify-content: center; 
                align-items: center; 
                display: none;
                border-bottom-left-radius: 1rem; 
                border-bottom-right-radius: 1rem; 
                text-shadow: 2px 2px 4px #000000;
            `;
            
            // Create an image element for the "Add/Remove" icon
            var addActionImage = document.createElement('img');
            addActionImage.src = './thumbUp.png'; // Path to the image
            addActionImage.alt = 'Add/Remove';
            addActionImage.style = `
                width: 90px; 
                height: 90px; 
            `;
            
            // Append the image to the overlay
            addActionOverlay.appendChild(addActionImage);

            // Update the color of the image based on data-status
            function updateThumbColor() {
                const status = resultDiv.dataset.status || "";
                const hasUsers = status.trim() !== ""; // Check if there are any users in data-status
                addActionImage.style.filter = hasUsers ? "none" : "grayscale(100%)"; // Gray if no users
            }
            
            // Call updateThumbColor initially and on data-status changes
            updateThumbColor();

            var userCountIndicator = document.createElement('div');
            userCountIndicator.style = `
                position: absolute; 
                top: 0px; 
                right: 0px; 
                width: 32px; 
                height: 32px; 
                border-radius: 16px; 
                background-color: rgba(0, 0, 0, 0.5); 
                color: white; 
                display: flex; 
                justify-content: center; 
                align-items: center; 
                font-weight: bold;
                box-shadow: 0px 2px 5px rgba(0, 0, 0, 0.5);
                cursor: pointer;
                z-index: 10;
            `;
            
            // Append the indicator to the resultDiv
            resultDiv.appendChild(userCountIndicator);

            userCountIndicator.addEventListener("click", (event) => {
                event.stopPropagation();
                showGameInfoModal(game);
            });

            // Initial update of the user count
            updateInfoIndicator(game, userCountIndicator);
            
            // Click handler for the overlay
            addActionOverlay.onclick = function(event) {
                createGameClickHandler(game, resultDiv, userCountIndicator)().then(updateThumbColor);
                hideOverlays(websiteOverlay, addActionOverlay);
                updateThumbColor();
                // Re-enable showing overlays on click
                resultDiv.onclick = showOverlaysFunction(websiteOverlay, addActionOverlay);
                event.stopPropagation(); // Prevent triggering clicks on underlying elements
            };

            resultDiv.style.position = 'relative';
            resultDiv.appendChild(websiteOverlay);
            resultDiv.appendChild(addActionOverlay);

            // Initial click on the game item shows the overlays
            resultDiv.onclick = showOverlaysFunction(websiteOverlay, addActionOverlay);

            resultDiv.appendChild(thumbnailImg);
            resultDiv.appendChild(nameDiv);

            rowDiv.appendChild(resultDiv);
        });

        hideLoadingOverlay();

        setUpGameFilter(gamesDiv, userUID);

        if (libraryChanges === changesBefore) {
            gamesLoadedAt = Date.now();
            gamesLoadedFor = userUID;
        }
    } catch (error) {
        console.error("Error fetching all games from Firestore:", error);
        alert("Failed to load games. Please try again later.");
        hideLoadingOverlay();
    }
}

function updateInfoIndicator(game, indicator) {
    const selectedCount = Array.isArray(game.status) ? game.status.length : 0;
    const ownerCount = Array.isArray(game.sharedOwners)
        ? game.sharedOwners.length
        : 1; // individual games have 1 owner

    const shouldShow =
        selectedCount > 0 || ownerCount >= 2;

    indicator.style.display = shouldShow ? "flex" : "none";
    indicator.textContent = "i";
}

function showOverlaysFunction(websiteOverlay, addActionOverlay) {
    return function() {
        // If the clicked game is already showing its overlays, hide them
        if (currentActiveOverlays.websiteOverlay === websiteOverlay &&
            currentActiveOverlays.addActionOverlay === addActionOverlay &&
            websiteOverlay.style.display !== 'none') {
            hideCurrentActiveOverlays(); // This will hide the overlays and reset currentActiveOverlays
        } else {
            // Hide any currently active overlays before showing the new ones
            hideCurrentActiveOverlays();
            websiteOverlay.style.display = 'flex';
            addActionOverlay.style.display = 'flex';
            // Update current active overlays to the new ones
            currentActiveOverlays.websiteOverlay = websiteOverlay;
            currentActiveOverlays.addActionOverlay = addActionOverlay;
        }
    };
}

function hideOverlays(websiteOverlay, addActionOverlay) {
    websiteOverlay.style.display = 'none';
    addActionOverlay.style.display = 'none';
}

function hideCurrentActiveOverlays() {
    if (currentActiveOverlays.websiteOverlay && currentActiveOverlays.addActionOverlay) {
        currentActiveOverlays.websiteOverlay.style.display = 'none';
        currentActiveOverlays.addActionOverlay.style.display = 'none';
    }
    // Reset current active overlays
    currentActiveOverlays = {
        websiteOverlay: null,
        addActionOverlay: null
    };
}

async function searchLibrary(button) {
    await auth.authStateReady();
    if (!isLoggedIn()) return;

    showLoadingOverlay(); // Show the overlay before starting the fetch
    document.getElementById('libraryResults').innerHTML = '';

    // Fetch the user's owned games from Firestore
    fetchUserGames()
        .then(gamesData => {
            const gamesDiv = document.getElementById('libraryResults');
            gamesDiv.innerHTML = ''; // Clear previous content

            // Sort the gamesData alphabetically
            const sortedGames = gamesData.sort((a, b) => a.name.localeCompare(b.name));

            // Create a row container for the results
            const currentRow = document.createElement('div');
            currentRow.className = 'result-row';
            gamesDiv.appendChild(currentRow);

            // Render each game
            sortedGames.forEach((game) => {
                const resultDiv = document.createElement('div');
                resultDiv.className = 'result-item';

                const thumbnailImg = document.createElement('img');
                thumbnailImg.loading = 'lazy'; // Only download pictures when they're shown
                thumbnailImg.src = game.thumbnail || './no-image.png';
                thumbnailImg.alt = game.name;
                thumbnailImg.className = 'thumbnail-img';

                const nameDiv = document.createElement('div');
                nameDiv.textContent = getGameLabel(game);
                nameDiv.className = 'game-name';

                // Attach the remove user-ownership click handler
                resultDiv.onclick = createRemoveClickHandler(game, resultDiv);

                resultDiv.appendChild(thumbnailImg);
                resultDiv.appendChild(nameDiv);

                currentRow.appendChild(resultDiv);
            });

            hideLoadingOverlay(); // Hide the overlay once loading is complete
        })
        .catch(error => {
            alert('An error occurred while loading your library. Please try again.');
            console.error(error);
            hideLoadingOverlay(); // Ensure overlay is hidden on error
        });

    button.scrollIntoView({ behavior: 'smooth' });
}

function toggleOwnerGames(ownerDiv) {
    // Use a robust check for empty string or 'none'
    if (!ownerDiv.style.display || ownerDiv.style.display === 'none') {
      ownerDiv.style.display = 'block';
    } else {
      ownerDiv.style.display = 'none';
    }
}

function createClickHandler(name, objectId, thumbnailPromise, status, newGame, resultDiv) {
    if (!isLoggedIn()) return;

    return async function() {
        try {
        // Construct the single game object
        const singleGame = {
            name,
            objectId: Number(objectId),
            thumbnail: await thumbnailPromise, // May still be loading
            status,
            newGame
        };

        // 1) Fetch the user's games
        const existingGames = await fetchUserGames();

        // 2) Make sure the user has a name to show others
        await ensureLibraryName();

        // 3) Check if user already owns this specific game
        const existingObjectIds = existingGames.map(g => g.objectId);
        if (!existingObjectIds.includes(singleGame.objectId)) {
            // Not owned: add the game
            const picks = await fetchExistingPicks([singleGame.objectId]);
            await addGame({ ...singleGame, status: picks.get(singleGame.objectId) });
            console.log("Game added to Firestore:", singleGame.name);
        } else {
            // Already owned
            alert("Game Was Already In Library");
        }

        // 4) Update the background color/animation
        resultDiv.style.backgroundColor = "green";
        resultDiv.style.animation = "spin-grow 1s linear forwards";

        } catch (err) {
        console.error("Error in createClickHandler:", err);
        alert("Could not add or check this game. Please try again later.");
        }
    };
}  

function createRemoveClickHandler(game, resultDiv) {
    if (!isLoggedIn()) return;
    
    return async function() {
        if (!confirm(`Remove "${getGameLabel(game)}" from your library?`)) return;

        try {
            await removeGame(game);
        } catch (error) {
            console.error("Error removing game:", error);
            alert(`"${getGameLabel(game)}" was not removed. Please try again.`);
            return;
        }

        // Apply CSS animation
        resultDiv.onclick = null;
        resultDiv.style.backgroundColor = 'red';
        resultDiv.style.animation = 'spin-shrink-fade 1s ease-out forwards';

        // Remove the element from the DOM after the animation ends
        resultDiv.addEventListener('animationend', function() {
            resultDiv.remove();
        });
    };
}

function createGameClickHandler(game, resultDiv, userCountIndicator) {
    return async function() {
        if (!isLoggedIn() || game.animating) return; // Prevent multiple clicks
        game.animating = true;

        const userUID = auth.currentUser.uid;

        const previousStatus = Array.isArray(game.status) ? game.status : [];
        const action = previousStatus.includes(userUID) ? "remove" : "add";

        // Show the change immediately, before the save finishes
        game.status = action === "add"
            ? [...previousStatus, userUID]
            : previousStatus.filter(uid => uid !== userUID);
        showGameStatus(game, resultDiv, userCountIndicator, userUID);

        try {
            await updateGame(game, action);
        } catch (err) {
            console.error("Error updating game status in Firestore:", err);
            // Nothing was saved, so put the tile back how it was
            game.status = previousStatus;
            showGameStatus(game, resultDiv, userCountIndicator, userUID);
            alert("Your selection was not saved. Please refresh the page and try again.");
            return;
        } finally {
            game.animating = false;
        }

        resultDiv.style.animation = "spin-grow 1s linear forwards";
        resultDiv.addEventListener(
            "animationend",
            () => { resultDiv.style.animation = ""; },
            { once: true }
        );
    };
}

// Make a game tile match game.status
function showGameStatus(game, resultDiv, userCountIndicator, userUID) {
    // Read by the thumb icon
    resultDiv.dataset.status = game.status;
    updateInfoIndicator(game, userCountIndicator);
    updateWantedInfo(resultDiv);

    if (game.status.includes(userUID)) {
        resultDiv.style.backgroundColor = "darkgreen"; // Selected by this user
    } else if (game.status.length > 0) {
        resultDiv.style.backgroundColor = "lightgreen"; // Selected by someone else
    } else {
        resultDiv.style.backgroundColor = ""; // Not selected by anyone
    }
}

function createOwnerHeaderClickHandler(ownerHeader, ownerDiv) {
    return function() {
        toggleOwnerGames(ownerDiv);
        ownerHeader.scrollIntoView({ behavior: 'smooth' });
    };
}

function sanitizeDocName(nameString) {
  return nameString
    .replace(/\//g, "-")
    .replace(/\./g, "-")
    .replace(/#/g, "-")
    .replace(/\$/g, "-")
    .replace(/\[/g, "-")
    .replace(/\]/g, "-")
    .replace(/\s+/g, "_")
    .trim();
}

async function updateGame(game, action) {
    const userUID = auth.currentUser.uid;
    const status = action === "add" ? arrayUnion(userUID) : arrayRemove(userUID);

    // Update every owner's copy together: either all of them save or none do
    const batch = writeBatch(db);
    game.copies.forEach(copy => {
        batch.update(doc(db, copy.ownerUID, copy.docName), { status });
    });
    await batch.commit();
    console.log(`Game status updated in Firestore for ${game.name}: ${action}`);
}

// Simplified: no "first-time" check in here
async function addGame(game) {
    const userUID = auth.currentUser.uid;
    const docName = sanitizeDocName(game.name) + "_" + game.objectId;
    const docRef = doc(db, userUID, docName);

    await setDoc(docRef, {
	    name: game.name,
	    objectId: game.objectId,
	    thumbnail: game.thumbnail,
	    newGame: game.newGame || "N",
	    addedAt: serverTimestamp(),
	    status: game.status || [] // picks already made on other owners' copies
    });

    markGamesChanged();
    console.log(`Created/updated doc in top-level collection ${userUID}: ${docName}`);
}

async function removeGame(game) {
  const userUID = auth.currentUser.uid;
  await deleteDoc(doc(db, userUID, game.docName));
  markGamesChanged();
  console.log(`Deleted doc '${game.docName}' from collection '${userUID}'`);
}

function showLoadingOverlay() {
    document.getElementById('loadingOverlay').style.display = 'block';
}

function hideLoadingOverlay() {
    document.getElementById('loadingOverlay').style.display = 'none';
}

// === User List Modal Logic ===
const userListModal = document.getElementById("userListModal");
const closeUserListModal = document.getElementById("closeUserListModal");
const userListElement = document.getElementById("userList");

closeUserListModal.addEventListener("click", () => {
  userListModal.style.display = "none";
  userListElement.innerHTML = "";
});

window.addEventListener("click", (event) => {
  if (event.target === userListModal) {
    userListModal.style.display = "none";
    userListElement.innerHTML = "";
  }
});

function showGameInfoModal(game) {
    const modal = document.getElementById("userListModal");
    const list = document.createDocumentFragment();

    // Selected By
    const selectedUIDs = Array.isArray(game.status) ? game.status : [];

    if (selectedUIDs.length > 0) {
        const header = document.createElement("div");
        header.textContent = "Selected By";
        header.style.fontWeight = "bold";
        header.style.marginTop = "8px";
        header.style.marginBottom = "4px";
        list.appendChild(header);

        for (const uid of selectedUIDs) {
            const li = document.createElement("li");
            li.textContent = userNames.get(uid) || "Unknown User";
            list.appendChild(li);
        }
    }

    // Owned By
    if (Array.isArray(game.sharedOwners) && game.sharedOwners.length >= 2) {
        const header = document.createElement("div");
        header.textContent = "Owned By";
        header.style.fontWeight = "bold";
        header.style.marginTop = "12px";
        header.style.marginBottom = "4px";
        list.appendChild(header);

        game.sharedOwners.forEach(owner => {
            const li = document.createElement("li");
            li.textContent = owner.libraryName || "Unknown Library";
            list.appendChild(li);
        });
    }

    document.getElementById("userList").replaceChildren(list);
    modal.style.display = "block";
}