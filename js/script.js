/* global $ */

$(".flag").click(function (e) {
  $(e.target).toggleClass("selected");

  var flagnames = [];
  var flags = [];

  $(".selected").each(function () {
    flagnames.push(this.title);
    flags.push("url(img/" + this.id + ".png)");
  });

  $("#flagname").text(flagnames.join(" + "));
  $("#result").css("background-image", flags.join(","));
});

$("#blendmode").change(function () {
  $("#result").css("background-blend-mode", this.value);
});

$(".blendmode").change(function () {
  $("#result").css("background-blend-mode", this.value);
});
