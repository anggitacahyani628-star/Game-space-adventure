const form = document.getElementById("loginForm");

if (form) {
  form.addEventListener("submit", function (event) {
    event.preventDefault();

    const username = document.getElementById("username").value.trim();
    const level = document.getElementById("level").value;

    if (!username) {
      return;
    }

    localStorage.setItem("playerUsername", username);
    localStorage.setItem("gameLevel", level);
    
    window.location.href = "game.html";
  });
}