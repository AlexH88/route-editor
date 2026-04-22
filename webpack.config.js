const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');

module.exports = {
  entry: './src/frontend/index.js',
  output: {
    path: path.resolve(__dirname, 'public'),
    filename: '[name].[contenthash].js',
    publicPath: '/',
  },
  module: {
    rules: [
      {
        test: /\.js$/,
        exclude: /node_modules/,
        use: { loader: 'babel-loader', options: { presets: ['@babel/preset-env'] } },
      },
      { test: /\.css$/, use: [MiniCssExtractPlugin.loader, 'css-loader'] },
    ],
  },
  plugins: [
    new CleanWebpackPlugin(),
    new HtmlWebpackPlugin({ template: './src/frontend/index.html' }),
    new MiniCssExtractPlugin({ filename: '[name].[contenthash].css' }),
  ],
  devServer: {
    static: './public',
    proxy: [  // ✅ Changed to an array of objects
      {
        context: ['/api', '/socket.io'],  // ✅ Define paths to proxy
        target: 'http://localhost:5000', // ✅ Backend server
        changeOrigin: true,               // ✅ Recommended for virtual hosted sites
        ws: true,                         // ✅ Enable WebSocket proxying for Socket.IO
      },
    ],
    port: 3000,
    hot: true,
    open: true,  // ✅ Automatically open browser
  },
  optimization: { splitChunks: { chunks: 'all' } },
};