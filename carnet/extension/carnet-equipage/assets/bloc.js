(function (blocs, el, editeur) {
  blocs.registerBlockType('carnet/equipage', {
    apiVersion: 3,
    title: 'Équipage seulement',
    description: 'Ce passage et ses fichiers ne sont jamais montrés au public.',
    category: 'text',
    icon: 'lock',
    keywords: ['interne', 'privé', 'équipage'],
    edit: function () {
      var props = editeur.useBlockProps({ style: { borderLeft: '4px solid #ecc55c', paddingLeft: '16px' } });
      return el.createElement('div', props,
        el.createElement('strong', { style: { fontSize: '13px' } }, 'Équipage seulement'),
        el.createElement(editeur.InnerBlocks, { template: [['core/paragraph', { placeholder: "Pour l'équipage…" }]] }));
    },
    save: function () { return el.createElement(editeur.InnerBlocks.Content); },
  });
})(window.wp.blocks, window.wp.element, window.wp.blockEditor);
