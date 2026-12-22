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
const MAX_COLLECTION_ATTEMPTS = 3;

// Last day of each Frog Con. Add the new date every year: "New" badges are
// cleared 30 days after each one.
const FROGCON_END_DATES = ["2026-02-01", "2027-01-31"];
const NEW_BADGE_DAYS = 30;

// Import Firebase modules
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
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
    if (user) {
        // User is logged in
        userStatus.textContent = user.email;
        loginButton.style.display = "none";
        logoutButton.style.display = "block";
    } else {
        // User is not logged in
        userStatus.textContent = "Not Logged In";
        loginButton.style.display = "block";
        logoutButton.style.display = "none";
    }

    // Call the appropriate function for the active tab
    if (activeTab === "Games") {
        if (user) {
            displayGamesTab();
        } else {
            document.getElementById("Games").innerHTML =
                "<h1>Make Your Selections</h1><p>Log in to see the games.</p>";
        }
    }
    if (!user) {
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

    if (tabName === 'Games') {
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
        const data = await fetchCollection(username, statusDiv);
        if (data && auth.currentUser) {
            prepareData(data);
        }
    } catch (error) {
        console.error(error);
        statusDiv.textContent = "Sorry, something went wrong. Please try again later.";
    } finally {
        button.disabled = false;
    }
}

// Returns the collection XML, or null after telling the user why there is none.
// BGG prepares collections in the background, so it may need a few tries.
async function fetchCollection(username, statusDiv) {
    for (let attempt = 1; attempt <= MAX_COLLECTION_ATTEMPTS; attempt++) {
        const response = await fetchFromBGG(`${BGG_COLLECTION_URL}?username=${encodeURIComponent(username)}`);
        if (!response.ok) throw new Error(`Collection request failed: ${response.status}`);
        const data = new DOMParser().parseFromString(await response.text(), "text/xml");

        if (data.getElementsByTagName('errors').length > 0) {
            statusDiv.textContent = "BGG couldn't find that collection. Please check your username.";
            return null;
        }
        if (data.getElementsByTagName('item').length > 0) return data;
        if (data.getElementsByTagName('items').length > 0) {
            statusDiv.textContent = "No games are marked as owned in that BGG collection.";
            return null;
        }

        if (attempt < MAX_COLLECTION_ATTEMPTS) {
            statusDiv.textContent =
                `Library not ready yet. Retrying (${attempt}/${MAX_COLLECTION_ATTEMPTS})...`;
            await new Promise(resolve => setTimeout(resolve, 10000));
        }
    }

    statusDiv.textContent = "BGG is still preparing your library. Please try again in a few minutes.";
    return null;
}

function prepareData(data) {
    const statusDiv = document.getElementById('statusMessage');
    statusDiv.innerHTML = 'Sorting Library...';

    // 1) Build extractedData from BGG XML
    const extractedData = [];
    const seenIds = new Set(); // BGG lists a game once per copy owned

    for (const item of data.getElementsByTagName('item')) {
      // Editions are nested <item> elements without an objectid; skip them
      const objectId = Number(item.getAttribute('objectid'));
      if (!objectId || seenIds.has(objectId)) continue;
      seenIds.add(objectId);

      const thumbnailElement = item.getElementsByTagName('thumbnail')[0];

      extractedData.push({
        name: item.getElementsByTagName('name')[0].textContent,
        objectId,
        thumbnail: thumbnailElement ? thumbnailElement.textContent : './no-image.png',
        status: [],
        newGame: 'Y'
      });
    }

    // Show the first 10 game names for confirmation
    const firstSet = extractedData.slice(0, 10).map(g => g.name).join('\n');
    const confirmation = confirm(
      `Here are the first 10 games from this collection:\n\n${firstSet}\n\nDoes this look correct?`
    );
    if (!confirmation) {
      statusDiv.innerHTML = '';
      return;
    }
  
    // 2) If confirmed, fetch user's Firestore games (via UID)
    statusDiv.innerHTML = 'Loading Library...';
  
    fetchUserGames().then(async (existingGames) => {
        // existingGames: array of { name, objectId, thumbnail, owners, ... }
        
        await ensureLibraryName();

        // 3) Remove user ownership for any existing games not in new extractedData
        const newObjectIds = extractedData.map(g => g.objectId);
        const gamesToRemove = existingGames.filter(g =>
            !newObjectIds.includes(g.objectId)
        );

        for (const game of gamesToRemove) {
            if (confirm(`Remove "${game.name}" from your ownership?`)) {
                await removeGame(game);
            }
        }

        // 4) Add new games from extractedData that user doesn't already own
        const existingObjectIds = existingGames.map(g => g.objectId);
        const uniqueGames = extractedData.filter(g =>
            !existingObjectIds.includes(g.objectId)
        );

        if (uniqueGames.length > 0) {
            const picks = await fetchExistingPicks([...new Set(uniqueGames.map(g => g.objectId))]);
            const addPromises = uniqueGames.map(g => addGame({ ...g, status: picks.get(g.objectId) }));
            Promise.all(addPromises)
            .then(() => {
                alert(`${uniqueGames.length} new game(s) added to your ownership.`);
                statusDiv.innerHTML = '';
            })
            .catch(error => {
                console.error('Error adding games:', error);
                alert('Failed to add some games. See console for details.');
                statusDiv.innerHTML = '';
            });
        } else {
            alert('No new games to add.');
            statusDiv.innerHTML = '';
        }
    })
    .catch(error => {
        console.error('Error importing games:', error);
        alert('An error occurred while importing your games. Please try again.');
        statusDiv.innerHTML = '';
    });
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

async function fetchAllGames() {
    const newBadgeCutoff = getNewBadgeCutoff();


    // Get all users (to know their UID and libraryName)
    const usersSnap = await getDocs(collection(db, "users"));
    let gameMap = new Map(); // key: objectId, value: game data plus owner info
  
    // Load every active user's top-level collection at the same time
    const activeUsers = usersSnap.docs.filter(userDoc => userDoc.data().isActive !== false);
    const gameSnaps = await Promise.all(
      activeUsers.map(userDoc => getDocs(collection(db, userDoc.id)))
    );

    activeUsers.forEach((userDoc, index) => {
      const userUID = userDoc.id;
      const libraryName = userDoc.data().libraryName || "(No Library Name)";

      gameSnaps[index].forEach(gameDoc => {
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
        if (userDoc.data().isActive === false) continue;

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

// Returns the game's thumbnail URL, or a placeholder if there isn't one
async function fetchThumbnail(gameId) {
    try {
        const response = await fetchFromBGG(`${BGG_DETAILS_URL}?id=${gameId}`);
        const data = new DOMParser().parseFromString(await response.text(), "text/xml");
        const thumbnail = data.getElementsByTagName('thumbnail')[0];
        if (thumbnail) return thumbnail.textContent;
    } catch (error) {
        console.error('Error fetching game details:', error);
    }
    return './no-image.png';
}

async function searchGames(button) {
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

function displaySearchResults(data, button) {
    var items = data.getElementsByTagName('item');
    var resultsDiv = document.getElementById('searchResults');
    resultsDiv.innerHTML = ''; // Clear previous results

    if (items.length === 0) {
        resultsDiv.textContent = 'No games found.';
        return;
    }

    var rowDiv = document.createElement('div');
    rowDiv.className = 'result-row';
    resultsDiv.appendChild(rowDiv);

    const maxItemsToShow = 18; // Maximum number of items to display
    for (var i = 0; i < Math.min(items.length, maxItemsToShow); i++) {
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

        // Fetch and display the thumbnail
        const image = thumbnailImg;
        const thumbnailPromise = fetchThumbnail(objectId);
        thumbnailPromise.then(url => { image.src = url; });

        // Setup click event
        resultDiv.onclick = createClickHandler(name, objectId, thumbnailPromise, status, newGame, resultDiv);

        rowDiv.appendChild(resultDiv);
    }

    button.scrollIntoView({ behavior: 'smooth' });
}

async function displayGamesTab() {
    if (!isLoggedIn()) return;

    await ensureLibraryName();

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

        // Create checkbox for toggling visibility (same as before)
        var checkboxDiv = document.createElement('div');
        checkboxDiv.className = 'checkbox-container';
        var checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = 'showSelected';
        checkbox.className = 'large-checkbox';
        checkbox.checked = false;
        var label = document.createElement('label');
        label.htmlFor = 'showSelected';
        label.textContent = ' Only show selected games';

        checkboxDiv.appendChild(checkbox);
        checkboxDiv.appendChild(label);
        gamesDiv.appendChild(checkboxDiv);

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
            if (a.newGame === "Y" && b.newGame !== "Y") return -1;
            if (a.newGame !== "Y" && b.newGame === "Y") return 1;
            return a.name.localeCompare(b.name);
        });

        var currentOwner = null;
        var ownerDiv;
        var rowDiv;

        individualGames.forEach(game => {
            if (game.libraryName !== currentOwner) {
                currentOwner = game.libraryName;
                ownerDiv = document.createElement('div');
                ownerDiv.className = 'owner-games';
                ownerDiv.style.display = 'none';

                var ownerHeader = document.createElement('h2');
                ownerHeader.textContent = currentOwner;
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

        checkbox.addEventListener('change', function() {
            const allGameItems = document.querySelectorAll('.result-item');
            allGameItems.forEach(item => {
                const hasUsers = item.dataset.status && item.dataset.status.trim() !== "";
                if (this.checked) {
                    if (!hasUsers) {
                        item.style.display = 'none';
                    }
                } else {
                    item.style.display = '';
                }
            });
        });
    } catch (error) {
        console.error("Error fetching all games from Firestore:", error);
        alert("Failed to load games. Please try again later.");
        hideLoadingOverlay();
    }
}

async function olddisplayGamesTab() {
    if (!isLoggedIn()) return;

    showLoadingOverlay();

    try {
        const gamesData = await fetchAllGames();
        const userUID = auth.currentUser ? auth.currentUser.uid : null;
        var gamesDiv = document.getElementById('Games');
        gamesDiv.innerHTML = '<h1>Make Your Selections</h1>'; // Clear previous content and add title

        // Create checkbox for toggling visibility
        var checkboxDiv = document.createElement('div');
        checkboxDiv.className = 'checkbox-container';
        var checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = 'showSelected';
        checkbox.className = 'large-checkbox';
        checkbox.checked = false;
        var label = document.createElement('label');
        label.htmlFor = 'showSelected';
        label.textContent = ' Only show selected games';

        checkboxDiv.appendChild(checkbox);
        checkboxDiv.appendChild(label);
        gamesDiv.appendChild(checkboxDiv);

        // Sort the gamesData: Group by owner, new games first within each group, then alphabetically by name
        var sortedGames = gamesData.sort((a, b) => {
            // Group by owner
            if (a.owner !== b.owner) {
                return a.owner.localeCompare(b.owner); // Alphabetical by owner
            }
        
            // Within the same owner, prioritize new games
            if (a.newGame === "Y" && b.newGame !== "Y") return -1;
            if (a.newGame !== "Y" && b.newGame === "Y") return 1;
        
            // If both are the same type (new or not), sort alphabetically by name
            return a.name.localeCompare(b.name);
        });


        var currentOwner = null;
        var ownerDiv;
        var rowDiv;

        sortedGames.forEach(game => {
            if (game.owner !== currentOwner) {
                // Create a new div for each owner
                currentOwner = game.owner;
                ownerDiv = document.createElement('div');
                ownerDiv.className = 'owner-games';
                ownerDiv.style.display = 'none';

                // Create a header for the owner's games
                var ownerHeader = document.createElement('h2');
                ownerHeader.textContent = currentOwner;
                ownerHeader.className = 'owner-header';
                ownerHeader.onclick = createOwnerHeaderClickHandler(ownerHeader, ownerDiv);

                gamesDiv.appendChild(ownerHeader);

                // Create a single rowDiv for this owner
                rowDiv = document.createElement('div');
                rowDiv.className = 'result-row';
                ownerDiv.appendChild(rowDiv);

                gamesDiv.appendChild(ownerDiv);
            }

            var resultDiv = document.createElement('div');
            resultDiv.className = 'result-item';
            
            let statusArray = Array.isArray(game.status) ? game.status : [];

            // Set background color based on whether the user’s UID is in `statusArray`
            if (userUID && statusArray.includes(userUID)) {
                resultDiv.style.backgroundColor = "darkgreen"; // Current user selected
            } else if (statusArray.length > 0) {
                resultDiv.style.backgroundColor = "lightgreen"; // At least one user selected
            } else {
                resultDiv.style.backgroundColor = ""; // Default background
            }


            resultDiv.dataset.status = statusArray;

            var thumbnailImg = document.createElement('img');
            thumbnailImg.src = game.thumbnail; // Assuming thumbnail URL is available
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
            `;
            
            // Append the indicator to the resultDiv
            resultDiv.appendChild(userCountIndicator);
            
            // Initial update of the user count
            updateInfoIndicator(game, userCountIndicator);
            
            // Click handler for the overlay
            addActionOverlay.onclick = function(event) {
                createGameClickHandler(game, resultDiv, userCountIndicator)();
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

        checkbox.addEventListener('change', function() {
            const allGameItems = document.querySelectorAll('.result-item');
            allGameItems.forEach(item => {
                // Check if data-status contains any text (indicating users)
                const hasUsers = item.dataset.status && item.dataset.status.trim() !== "";
        
                // Apply display logic
                if (this.checked) {
                    if (!hasUsers) {
                        item.style.display = 'none'; // Hide games with no users
                    }
                } else {
                    item.style.display = ''; // Show all games
                }
            });
        });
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

function searchLibrary(button) {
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
                thumbnailImg.src = game.thumbnail || './no-image.png';
                thumbnailImg.alt = game.name;
                thumbnailImg.className = 'thumbnail-img';

                const nameDiv = document.createElement('div');
                nameDiv.textContent = game.name;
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
        if (!confirm(`Remove "${game.name}" from your library?`)) return;

        try {
            await removeGame(game);
        } catch (error) {
            console.error("Error removing game:", error);
            alert(`"${game.name}" was not removed. Please try again.`);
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
    // Read by the "Only show selected games" filter and the thumb icon
    resultDiv.dataset.status = game.status;
    updateInfoIndicator(game, userCountIndicator);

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

    console.log(`Created/updated doc in top-level collection ${userUID}: ${docName}`);
}

async function removeGame(game) {
  const userUID = auth.currentUser.uid;
  await deleteDoc(doc(db, userUID, game.docName));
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

let gameInfoRequest = 0;

async function showGameInfoModal(game) {
    const request = ++gameInfoRequest;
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
            let displayName = "Unknown User";

            try {
                const userDoc = await getDoc(doc(db, "users", uid));
                if (userDoc.exists()) {
                    displayName =
                        userDoc.data().libraryName || "Unknown User";
                }
            } catch (err) {
                console.warn("Failed to fetch user", uid, err);
            }

            const li = document.createElement("li");
            li.textContent = displayName;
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

    if (request !== gameInfoRequest) return; // A newer tap replaced this one
    document.getElementById("userList").replaceChildren(list);
    modal.style.display = "block";
}