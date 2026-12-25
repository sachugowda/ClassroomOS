// Paraphrased topic mapping of the published CSE-2004 curriculum.
// Minutes are planning defaults, not an official session allocation.
export const course = {
  code: 'CSE-2004',
  title: 'Data Structures and Algorithms',
  source: 'https://iiitbhopal.ac.in/Document/ss/CSE-2004.html',
  modules: [
    {id:'m1',name:'Foundations',topics:[
      ['adt','Abstract data types and data representation',35],
      ['types','Elementary types and choosing data structures',30],
      ['analysis','Algorithm analysis and asymptotic notation',50],
      ['recursion','Functions and linear, binary and multiple recursion',60]
    ]},
    {id:'m2',name:'Linear structures',topics:[
      ['arrays','Arrays and multidimensional representation',50],
      ['sparse','Sparse matrices',35],
      ['pointers','Structures and pointers',50],
      ['stacks','Stacks: representation, operations and applications',60],
      ['expressions','Prefix, postfix and infix conversion',50],
      ['hanoi','Recursion and Towers of Hanoi',40],
      ['queues','Queue variants and applications',50],
      ['lists','Linked list variants',60],
      ['linked-implement','Stacks and queues using linked lists',40]
    ]},
    {id:'m3',name:'Trees',topics:[
      ['binary-trees','Binary trees and binary search trees',60],
      ['traversal','Tree traversals',40],
      ['expression-trees','Expression manipulation and symbol tables',45],
      ['balanced','Height-balanced trees',50],
      ['red-black','Red-black trees',50]
    ]},
    {id:'m4',name:'Graphs',topics:[
      ['graph-rep','Graph representations',40],
      ['graph-search','Depth-first and breadth-first search',60],
      ['mst','Minimum spanning trees',50],
      ['shortest','Shortest-path algorithms',50],
      ['dag','Graph applications and directed acyclic graphs',45]
    ]},
    {id:'m5',name:'Searching and sorting',topics:[
      ['search','Sequential and binary search',45],
      ['hash','Hashing',45],
      ['sorting-types','Internal and external sorting',35],
      ['simple-sort','Selection, bubble and insertion sort',60],
      ['distribution-sort','Radix and bucket sort',50]
    ]}
  ]
};
export const topics = course.modules.flatMap(m => m.topics.map(([id,title,minutes]) => ({id,title,minutes,module:m.id})));
