(function(){var l=[].slice.call(document.querySelectorAll('.lg-toc a'));if(!('IntersectionObserver' in window)||!l.length)return;
var m={};l.forEach(function(a){m[a.getAttribute('href').slice(1)]=a});
var o=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){l.forEach(function(a){a.classList.remove('on')});var a=m[e.target.id];if(a)a.classList.add('on')}})},{rootMargin:'0px 0px -75% 0px'});
document.querySelectorAll('.lg-doc h2[id]').forEach(function(h){o.observe(h)});})();
