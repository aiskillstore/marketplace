const install = el("install");
el("try-skill").onclick = () => install.showModal();
install.addEventListener("keydown", event => event.stopPropagation());
install.addEventListener("click", event => {
  if(event.target !== install) return;
  const box = install.getBoundingClientRect();
  if(event.clientX < box.left || event.clientX > box.right ||
     event.clientY < box.top || event.clientY > box.bottom) install.close();
});
const english = studioLanguage() === "en";
document.title = english ? "Inbox Autopsy · Explore 568 emails" : "Археология знаний · 568 писем";
const home = document.createElement("a");
home.id = "home";
home.href = "./";
home.setAttribute("aria-label", english ? "Return to the first discovery" : "К первой находке");
const heading = document.querySelector("header h1");
home.append(...heading.childNodes);
heading.append(home);
el("archive").textContent = english ? "568 fictional emails" : "568 вымышленных писем";
